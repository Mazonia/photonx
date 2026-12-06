"""
FITS Processor — Image Handling & Conversion
=============================================
Fetches FITS cutouts from IRSA, extracts image data from
SPHEREx multi-extension FITS files, and converts to PNG.
"""

from __future__ import annotations

import base64
import io
import logging
from urllib.parse import urlparse

import httpx
import numpy as np
from PIL import Image

from config import settings
from cache import cutout_cache
from services.spherex import channel_to_band, channel_to_wavelength, stable_seed

logger = logging.getLogger("photonx.fits")


async def fetch_cutout_png(
    image_url: str,
    ra: float,
    dec: float,
    size_arcsec: float = 120.0,
    channel: int = 42,
) -> dict:
    """
    Fetch a FITS cutout from IRSA and return as base64-encoded PNG.

    For demo/fallback: generates a synthetic infrared-style image.

    Args:
        image_url: IRSA image access URL
        ra: Right Ascension in degrees
        dec: Declination in degrees
        size_arcsec: Cutout size in arcseconds
        channel: SPHEREx spectral channel (0-101)

    Returns:
        Dictionary with base64 PNG, dimensions, and metadata
    """
    cache_key = f"cutout:{ra:.4f}:{dec:.4f}:{channel}:{size_arcsec}"
    cached = cutout_cache.get(cache_key)
    if cached is not None:
        return cached

    if _is_allowed_image_url(image_url):
        try:
            # Try fetching real FITS data from IRSA
            cutout_url = _build_cutout_url(image_url, ra, dec, size_arcsec)
            async with httpx.AsyncClient(timeout=settings.irsa.timeout_seconds) as client:
                resp = await client.get(cutout_url)
                resp.raise_for_status()

                # Try to parse as FITS
                try:
                    from astropy.io import fits as astro_fits

                    hdu_list = astro_fits.open(io.BytesIO(resp.content))
                    # SPHEREx MEF: channel data is in extensions
                    ext_idx = min(channel, len(hdu_list) - 1)
                    if ext_idx > 0 and hdu_list[ext_idx].data is not None:
                        img_data = hdu_list[ext_idx].data
                    elif hdu_list[0].data is not None:
                        img_data = hdu_list[0].data
                    else:
                        img_data = _generate_synthetic_image(ra, dec, channel)
                    hdu_list.close()
                except Exception:
                    img_data = _generate_synthetic_image(ra, dec, channel)

                img_b64, w, h = _array_to_png_base64(img_data, channel)
                result = {
                    "position": {"ra": ra, "dec": dec},
                    "epoch": "2025-W18",
                    "channel": channel,
                    "wavelength_um": _channel_to_wavelength(channel),
                    "band": channel_to_band(channel),
                    "image_base64": img_b64,
                    "width": w,
                    "height": h,
                }
                cutout_cache.set(cache_key, result)
                return result

        except Exception as e:
            logger.warning(f"FITS fetch failed for ({ra}, {dec}), channel {channel}: {e}")

    # Fallback / Direct synthesis for positions without direct MEF URL
    img_data = _generate_synthetic_image(ra, dec, channel)
    img_b64, w, h = _array_to_png_base64(img_data, channel)
    result = {
        "position": {"ra": ra, "dec": dec},
        "epoch": "2025-W18",
        "channel": channel,
        "wavelength_um": _channel_to_wavelength(channel),
        "band": channel_to_band(channel),
        "image_base64": img_b64,
        "width": w,
        "height": h,
        "demo_mode": True,
    }
    cutout_cache.set(cache_key, result)
    return result


ALLOWED_IMAGE_HOSTS = ("irsa.ipac.caltech.edu", "irsa-dev.ipac.caltech.edu")


def _is_allowed_image_url(url: str) -> bool:
    """Only fetch from IRSA over HTTPS, so the endpoint can't be used to reach arbitrary hosts."""
    if not url:
        return False
    parsed = urlparse(url)
    return parsed.scheme == "https" and (parsed.hostname or "") in ALLOWED_IMAGE_HOSTS


def _build_cutout_url(image_url: str, ra: float, dec: float, size_arcsec: float) -> str:
    """Build an IRSA cutout URL from an image access URL."""
    size_deg = size_arcsec / 3600.0
    if "?" in image_url:
        return f"{image_url}&center={ra},{dec}d&size={size_deg}"
    return f"{image_url}?center={ra},{dec}d&size={size_deg}"


PIXEL_SCALE_ARCSEC = 6.15  # SPHEREx detector pixel scale


def _planck_ratio(wavelength_um: float, temp_k: float, ref_um: float = 2.2) -> float:
    """Blackbody brightness at ``wavelength_um`` relative to ``ref_um`` (λ·B_λ units)."""
    c2 = 14387.77  # hc/k in µm·K

    def lam_b(lam: float) -> float:
        x = min(c2 / (lam * temp_k), 500.0)
        return lam ** -4 / np.expm1(x)

    return float(lam_b(wavelength_um) / lam_b(ref_um))


def _field_catalogue(ra: float, dec: float, size: int) -> list[tuple[float, float, float, float]]:
    """
    Deterministic star list for a field: (x, y, flux at 2.2 µm, temperature K).

    Seeded only by the (rounded) field centre, so every channel and every epoch
    of the same field shows the same stars. That is what makes epoch
    differencing meaningful.
    """
    rng = np.random.default_rng(stable_seed("field", round(ra, 3), round(dec, 3)))
    n_stars = int(rng.integers(25, 70))
    stars = []
    for _ in range(n_stars):
        x0, y0 = rng.uniform(2, size - 2, size=2)
        flux = float(rng.pareto(1.6) * 0.15 + 0.08)
        temp = float(rng.choice([3200, 4200, 5200, 6500, 9000], p=[0.35, 0.3, 0.2, 0.1, 0.05]))
        stars.append((float(x0), float(y0), flux, temp))
    return stars


def _stamp(img: np.ndarray, x0: float, y0: float, flux: float, sigma: float) -> None:
    """Add a Gaussian PSF to ``img`` using a small stamp instead of the whole frame."""
    h, w = img.shape
    r = int(np.ceil(4 * sigma))
    xi, yi = int(round(x0)), int(round(y0))
    x_lo, x_hi = max(0, xi - r), min(w, xi + r + 1)
    y_lo, y_hi = max(0, yi - r), min(h, yi + r + 1)
    if x_lo >= x_hi or y_lo >= y_hi:
        return
    yy, xx = np.mgrid[y_lo:y_hi, x_lo:x_hi]
    img[y_lo:y_hi, x_lo:x_hi] += flux * np.exp(-((xx - x0) ** 2 + (yy - y0) ** 2) / (2 * sigma ** 2))


def render_field(
    ra: float,
    dec: float,
    channel: int,
    size: int = 128,
    extra_sources: list[tuple[float, float, float, float]] | None = None,
    noise_key: object = "",
) -> np.ndarray:
    """
    Render a synthetic SPHEREx-like frame of a field at one channel.

    ``extra_sources`` are additional (x, y, flux, temperature) points, used by
    the diff engine to place moving objects. ``noise_key`` changes only the
    pixel noise, so two epochs share stars but not noise, like real data.
    """
    wavelength = channel_to_wavelength(channel)
    # The PSF grows with wavelength (diffraction-limited 20 cm telescope).
    sigma = 1.1 + 0.25 * wavelength
    noise_rng = np.random.default_rng(stable_seed("noise", round(ra, 3), round(dec, 3), channel, noise_key))

    # Sky background: zodiacal light falls toward 3.5 µm, then thermal rises.
    background = 0.08 + 0.02 * abs(wavelength - 3.5)
    img = noise_rng.normal(loc=background, scale=0.015, size=(size, size))

    for x0, y0, flux, temp in _field_catalogue(ra, dec, size) + list(extra_sources or []):
        _stamp(img, x0, y0, flux * _planck_ratio(wavelength, temp), sigma)

    # Occasionally an extended galaxy or nebula, also fixed per field.
    field_rng = np.random.default_rng(stable_seed("extended", round(ra, 3), round(dec, 3)))
    if field_rng.random() > 0.55:
        cx, cy = field_rng.uniform(size * 0.2, size * 0.8, size=2)
        sx, sy = field_rng.uniform(5, 18, size=2)
        yy, xx = np.mgrid[0:size, 0:size]
        img += 0.35 * np.exp(-(((xx - cx) / sx) ** 2 + ((yy - cy) / sy) ** 2))

    return np.clip(img, 0, None)


def _generate_synthetic_image(ra: float, dec: float, channel: int, size: int = 128) -> np.ndarray:
    """Backwards-compatible wrapper around :func:`render_field`."""
    return render_field(ra, dec, channel, size)


def _array_to_png_base64(data: np.ndarray, channel: int = 42) -> tuple[str, int, int]:
    """
    Convert a 2D numpy array to a false-color infrared PNG, base64-encoded.

    Uses a custom infrared colormap: deep blue → teal → gold → white.
    """
    if data.ndim > 2:
        data = data[0] if data.shape[0] < data.shape[-1] else data[:, :, 0]

    # Normalize with asinh stretch (common in astronomy)
    vmin = np.percentile(data, 1)
    vmax = np.percentile(data, 99.5)
    if vmax <= vmin:
        vmax = vmin + 1.0

    normalized = np.clip((data - vmin) / (vmax - vmin), 0, 1)
    stretched = np.arcsinh(normalized * 10) / np.arcsinh(10)

    # Apply infrared false-color palette
    rgb = _apply_ir_colormap(stretched, channel)

    img = Image.fromarray(rgb, mode="RGB")
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")

    return b64, img.width, img.height


def _apply_ir_colormap(normalized: np.ndarray, channel: int = 42) -> np.ndarray:
    """
    Apply a custom infrared colormap.

    Shorter wavelengths → blue-teal palette
    Longer wavelengths → amber-gold palette
    """
    h, w = normalized.shape
    rgb = np.zeros((h, w, 3), dtype=np.uint8)

    wavelength = _channel_to_wavelength(channel)

    if wavelength < 2.0:
        # Near-IR: deep space → teal → white
        r = np.clip(normalized * 0.3 + normalized ** 3 * 0.7, 0, 1) * 200
        g = np.clip(normalized * 0.7 + normalized ** 2 * 0.3, 0, 1) * 230
        b = np.clip(normalized * 0.5 + normalized ** 1.5 * 0.5, 0, 1) * 255
    elif wavelength < 3.5:
        # Mid-IR: deep space → teal-gold
        r = np.clip(normalized ** 1.5, 0, 1) * 240
        g = np.clip(normalized * 0.8, 0, 1) * 200
        b = np.clip(normalized * 0.3, 0, 1) * 150
    else:
        # Far-IR: deep space → gold → white
        r = np.clip(normalized * 0.9 + normalized ** 2 * 0.1, 0, 1) * 240
        g = np.clip(normalized * 0.75, 0, 1) * 192
        b = np.clip(normalized * 0.2, 0, 1) * 100

    rgb[:, :, 0] = np.clip(r, 0, 255).astype(np.uint8)
    rgb[:, :, 1] = np.clip(g, 0, 255).astype(np.uint8)
    rgb[:, :, 2] = np.clip(b, 0, 255).astype(np.uint8)

    return rgb


def _channel_to_wavelength(channel: int) -> float:
    """Convert SPHEREx channel number (0-101) to wavelength in microns."""
    return channel_to_wavelength(channel)

