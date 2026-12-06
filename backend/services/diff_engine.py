"""
Diff Engine — Epoch Differencing & Mover Detection
=====================================================
Subtracts two SPHEREx epochs of the same field and looks for sources that
moved. A moving source leaves a *dipole* in the difference image: a negative
lobe where it was in epoch A and a positive lobe where it is in epoch B.

Until per-epoch SPHEREx frames are fetched directly, both epochs are rendered
by ``fits_processor.render_field`` from the same deterministic star list, so
static stars cancel and only the injected movers (plus noise) remain. The
detection code below is written for real frames as well.
"""

from __future__ import annotations

import base64
import io
import logging
import math
from collections import deque

import numpy as np
from PIL import Image

from services.fits_processor import PIXEL_SCALE_ARCSEC, render_field
from services.spherex import channel_to_wavelength, epoch_delta_months, stable_seed, wrap_ra

logger = logging.getLogger("photonx.diff")

IMAGE_SIZE = 128

# Known fast movers that the demo injects when the field contains them.
# Proper motions in mas/yr (µα·cosδ, µδ).
BENCHMARK_MOVERS = (
    {"id": "mover-barnard", "name": "Barnard's Star", "ra": 269.4521, "dec": 4.6933,
     "pm_ra": -802.8, "pm_dec": 10362.5, "flux": 1.6, "temp": 3134,
     "simbad": "Barnard's Star (V* V2500 Oph)", "classification": "Known high proper-motion star (benchmark)"},
    {"id": "mover-wise0855", "name": "WISE 0855-0714", "ra": 133.7933, "dec": -7.2451,
     "pm_ra": -8118.0, "pm_dec": 680.0, "flux": 0.9, "temp": 285,
     "simbad": "WISE J085510.83-071442.5", "classification": "Known Y-type brown dwarf (Planet X analogue)"},
    {"id": "mover-proxima", "name": "Proxima Centauri", "ra": 217.4289, "dec": -62.6795,
     "pm_ra": -3781.3, "pm_dec": 769.8, "flux": 1.4, "temp": 3042,
     "simbad": "Proxima Centauri (V* V645 Cen)", "classification": "Known high proper-motion star (benchmark)"},
)


def _position_angle(dx_east: float, dy_north: float) -> float:
    """Position angle in degrees, measured from north through east."""
    return (math.degrees(math.atan2(dx_east, dy_north)) + 360.0) % 360.0


def _pixel_to_sky(ra: float, dec: float, x: float, y: float, size: int) -> tuple[float, float]:
    """
    Convert image pixels to sky coordinates.

    Images are drawn north up, east left (as on the sky), so +x is west.
    """
    cos_dec = max(math.cos(math.radians(dec)), 1e-6)
    ox = x - size / 2
    oy = size / 2 - y  # image y grows downward; north is up
    d_ra = -ox * PIXEL_SCALE_ARCSEC / 3600.0 / cos_dec
    d_dec = oy * PIXEL_SCALE_ARCSEC / 3600.0
    return round(wrap_ra(ra + d_ra), 6), round(max(-90.0, min(90.0, dec + d_dec)), 6)


def _plan_movers(ra: float, dec: float, months: float, size: int) -> list[dict]:
    """Place benchmark movers in the field, plus a few seeded faint candidates."""
    movers: list[dict] = []
    years = months / 12.0
    cos_dec = max(math.cos(math.radians(dec)), 1e-6)
    half_fov_deg = size / 2 * PIXEL_SCALE_ARCSEC / 3600.0

    for b in BENCHMARK_MOVERS:
        d_ra = (b["ra"] - ra + 540.0) % 360.0 - 180.0
        ox = -d_ra * cos_dec * 3600.0 / PIXEL_SCALE_ARCSEC
        oy = (b["dec"] - dec) * 3600.0 / PIXEL_SCALE_ARCSEC
        if abs(ox) * PIXEL_SCALE_ARCSEC / 3600.0 > half_fov_deg or abs(oy) * PIXEL_SCALE_ARCSEC / 3600.0 > half_fov_deg:
            continue
        # Shift in pixels; east is -x on the image.
        sx = -(b["pm_ra"] / 1000.0) * years / PIXEL_SCALE_ARCSEC
        sy = (b["pm_dec"] / 1000.0) * years / PIXEL_SCALE_ARCSEC
        movers.append({**b, "x": size / 2 + ox, "y": size / 2 - oy, "sx": sx, "sy": -sy, "known": True})

    rng = np.random.default_rng(stable_seed("movers", round(ra, 3), round(dec, 3)))
    for i in range(int(rng.integers(2, 5))):
        # Faint field movers: 0.3-1.5 px per six months (asteroid or nearby dwarf).
        rate_px = float(rng.uniform(0.6, 2.4)) * (months / 6.0)
        angle = float(rng.uniform(0, 2 * math.pi))
        movers.append({
            "id": f"cand-{i + 1}",
            "name": f"PX-{int(rng.integers(1000, 9999))}",
            "x": float(rng.uniform(18, size - 18)),
            "y": float(rng.uniform(18, size - 18)),
            "sx": rate_px * math.sin(angle),
            "sy": -rate_px * math.cos(angle),
            "flux": float(rng.uniform(0.35, 1.1)),
            "temp": float(rng.choice([450, 900, 2600, 5000])),
            "known": False,
        })
    return movers


async def compute_diff(
    ra: float,
    dec: float,
    epoch_a: str = "2025-W18",
    epoch_b: str = "2025-W44",
    channel: int = 48,
    threshold: float = 3.0,
) -> dict:
    """Difference two epochs of a field and return the image plus mover candidates."""
    months = epoch_delta_months(epoch_a, epoch_b)
    wavelength = channel_to_wavelength(channel)
    base = {
        "position": {"ra": ra, "dec": dec},
        "epoch_a": epoch_a,
        "epoch_b": epoch_b,
        "channel": channel,
        "wavelength_um": wavelength,
        "threshold_sigma": threshold,
        "baseline_months": round(months, 1),
        "pixel_scale_arcsec": PIXEL_SCALE_ARCSEC,
        "demo_mode": True,
    }

    if epoch_a == epoch_b:
        noise = np.random.default_rng(stable_seed("null", round(ra, 3), round(dec, 3), channel)).normal(0, 0.015, (IMAGE_SIZE, IMAGE_SIZE))
        return {
            **base,
            "diff_image_base64": _diff_to_png(noise),
            "candidates": [],
            "status": "Both epochs are the same, so the difference is pure noise and nothing can move.",
        }

    movers = _plan_movers(ra, dec, months, IMAGE_SIZE)
    sources_a = [(m["x"], m["y"], m["flux"], m["temp"]) for m in movers]
    sources_b = [(m["x"] + m["sx"], m["y"] + m["sy"], m["flux"], m["temp"]) for m in movers]
    img_a = render_field(ra, dec, channel, IMAGE_SIZE, sources_a, noise_key=epoch_a)
    img_b = render_field(ra, dec, channel, IMAGE_SIZE, sources_b, noise_key=epoch_b)
    diff = img_b - img_a

    psf_sigma = 1.1 + 0.25 * wavelength
    candidates = _detect_movers(diff, ra, dec, threshold, movers, months, img_b=img_b, psf_sigma=psf_sigma)
    return {
        **base,
        "diff_image_base64": _diff_to_png(diff),
        "candidates": candidates,
        "status": f"{len(candidates)} candidate(s) above {threshold:g}σ across a {months:.1f}-month baseline.",
    }


def _robust_sigma(arr: np.ndarray) -> float:
    """Noise estimate from the median absolute deviation (ignores the sources themselves)."""
    med = float(np.median(arr))
    mad = float(np.median(np.abs(arr - med)))
    return 1.4826 * mad if mad > 0 else float(np.std(arr)) or 1.0


def _components(mask: np.ndarray, min_pixels: int = 3) -> list[np.ndarray]:
    """4-connected components of a boolean mask (iterative BFS, no recursion)."""
    seen = np.zeros_like(mask, dtype=bool)
    h, w = mask.shape
    blobs: list[np.ndarray] = []
    for sy, sx in np.argwhere(mask):
        if seen[sy, sx]:
            continue
        queue = deque([(sy, sx)])
        seen[sy, sx] = True
        pixels = []
        while queue:
            y, x = queue.popleft()
            pixels.append((y, x))
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    queue.append((ny, nx))
        if len(pixels) >= min_pixels:
            blobs.append(np.array(pixels))
    return blobs


def _blob_summary(diff: np.ndarray, pixels: np.ndarray) -> dict:
    values = np.abs(diff[pixels[:, 0], pixels[:, 1]])
    weights = values / values.sum() if values.sum() > 0 else np.full(len(values), 1 / len(values))
    return {
        "y": float(np.sum(pixels[:, 0] * weights)),
        "x": float(np.sum(pixels[:, 1] * weights)),
        "peak": float(values.max()),
        "npix": int(len(pixels)),
    }


def _detect_movers(
    diff: np.ndarray,
    ra: float,
    dec: float,
    threshold: float,
    movers: list[dict] | None = None,
    months: float = 6.0,
    img_b: np.ndarray | None = None,
    psf_sigma: float | None = None,
) -> list[dict]:
    """
    Find dipoles in a difference image.

    Positive and negative blobs above ``threshold``·σ are paired when they lie
    within a few pixels of each other; the vector from the negative to the
    positive lobe is the motion. Unpaired blobs are reported as variables.
    """
    sigma = _robust_sigma(diff)
    pos = [_blob_summary(diff, p) for p in _components(diff > threshold * sigma)]
    neg = [_blob_summary(diff, p) for p in _components(diff < -threshold * sigma)]
    size = diff.shape[0]
    max_pair_px = 12.0

    used_neg: set[int] = set()
    candidates: list[dict] = []
    for p in sorted(pos, key=lambda b: -b["peak"]):
        best, best_d = None, max_pair_px
        for j, n in enumerate(neg):
            if j in used_neg:
                continue
            d = math.hypot(p["x"] - n["x"], p["y"] - n["y"])
            if d < best_d:
                best, best_d = j, d
        if best is not None:
            used_neg.add(best)
            n = neg[best]
            dx_px, dy_px = p["x"] - n["x"], p["y"] - n["y"]
            mid_x, mid_y = (p["x"] + n["x"]) / 2, (p["y"] + n["y"]) / 2
            peak = max(p["peak"], n["peak"])
            if img_b is not None and psf_sigma:
                # Blended lobes sit about one PSF width apart whatever the motion,
                # so the shift is measured by fitting a dipole model instead.
                fitted = _fit_dipole(diff, img_b, mid_x, mid_y, psf_sigma, dx_px, dy_px)
                if fitted is not None:
                    dx_px, dy_px = fitted
            shift_arcsec = math.hypot(dx_px, dy_px) * PIXEL_SCALE_ARCSEC
            pa = _position_angle(-dx_px, -dy_px)  # +x is west, +y is south
            kind = "mover"
        else:
            mid_x, mid_y, peak = p["x"], p["y"], p["peak"]
            shift_arcsec, pa, kind = 0.0, None, "brightened"
        candidates.append(_candidate(ra, dec, size, mid_x, mid_y, peak, sigma, shift_arcsec, pa, kind, movers, months))

    for j, n in enumerate(neg):
        if j not in used_neg:
            candidates.append(_candidate(ra, dec, size, n["x"], n["y"], n["peak"], sigma, 0.0, None, "faded", movers, months))

    candidates.sort(key=lambda c: c["sigma"], reverse=True)
    for i, c in enumerate(candidates):
        c.setdefault("id", f"cand-{i + 1}")
    return candidates[:20]


def _fit_dipole(diff, img_b, x0, y0, psf_sigma, dx0, dy0) -> tuple[float, float] | None:
    """
    Fit the displacement (pixels) of a source whose dipole is centred near (x0, y0).

    The model is ``F · (P(r - r_B) − P(r - r_A))`` with r_A,B = centre ∓ Δ/2 and
    a Gaussian PSF ``P``. Static stars cancel in the difference, so neighbours
    barely bias it. ``F`` comes from fitting the PSF to epoch B (the difference
    alone only constrains F·Δ for small shifts). A few Gauss-Newton steps from
    the lobe-separation guess converge for blended and resolved lobes alike;
    simply measuring the lobe separation would report about one PSF width for
    any sub-pixel motion.
    """
    h, w = diff.shape
    s2 = psf_sigma ** 2
    r = int(math.ceil(3 * psf_sigma + math.hypot(dx0, dy0) / 2))
    xi, yi = int(round(x0)), int(round(y0))
    x_lo, x_hi = max(0, xi - r), min(w, xi + r + 1)
    y_lo, y_hi = max(0, yi - r), min(h, yi + r + 1)
    yy, xx = np.mgrid[y_lo:y_hi, x_lo:x_hi].astype(np.float64)
    d = diff[y_lo:y_hi, x_lo:x_hi]
    sky = img_b[y_lo:y_hi, x_lo:x_hi] - np.median(img_b)

    def psf(cx, cy):
        return np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * s2)) / (2 * math.pi * s2)

    def solve(dx, dy, flux, fit_flux):
        for _ in range(15):
            bx, by, ax, ay = x0 + dx / 2, y0 + dy / 2, x0 - dx / 2, y0 - dy / 2
            pb, pa = psf(bx, by), psf(ax, ay)
            if flux is None or not fit_flux:
                flux = float(np.sum(sky * pb) / np.sum(pb ** 2))
            if flux <= 0:
                return None
            resid = d - flux * (pb - pa)
            cols = [
                flux / 2 * ((xx - bx) / s2 * pb + (xx - ax) / s2 * pa),
                flux / 2 * ((yy - by) / s2 * pb + (yy - ay) / s2 * pa),
            ]
            if fit_flux:
                cols.append(pb - pa)
            jac = np.stack([c.ravel() for c in cols], axis=1)
            step, *_ = np.linalg.lstsq(jac, resid.ravel(), rcond=None)
            dx += float(np.clip(step[0], -1.0, 1.0))
            dy += float(np.clip(step[1], -1.0, 1.0))
            if fit_flux:
                flux = max(1e-6, flux + float(step[2]))
            if abs(step[0]) < 1e-3 and abs(step[1]) < 1e-3:
                break
        return dx, dy, flux

    # Flux from epoch B: robust for small shifts, where the difference alone
    # only constrains flux × shift.
    fixed = solve(dx0, dy0, None, fit_flux=False)
    if fixed is None:
        return None
    dx, dy, flux = fixed
    # Once the lobes are about a PSF width apart, flux and shift separate in the
    # difference image, so fit them together. This removes the bias from a
    # bright static neighbour leaking into the epoch-B flux.
    if math.hypot(dx, dy) > psf_sigma:
        joint = solve(dx, dy, flux, fit_flux=True)
        if joint is not None and math.isfinite(joint[0]) and math.isfinite(joint[1]):
            dx, dy, _ = joint
    if not (math.isfinite(dx) and math.isfinite(dy)) or math.hypot(dx, dy) > 2 * r:
        return None
    return dx, dy


def _candidate(ra, dec, size, x, y, peak, sigma, shift_arcsec, pa, kind, movers, months) -> dict:
    c_ra, c_dec = _pixel_to_sky(ra, dec, x, y, size)
    snr = peak / sigma if sigma > 0 else 0.0
    match = None
    for m in movers or []:
        mx, my = m["x"] + m["sx"] / 2, m["y"] + m["sy"] / 2
        if math.hypot(mx - x, my - y) < 4:
            match = m
            break

    if kind == "mover":
        rate = shift_arcsec / max(months / 12.0, 1e-6)
        classification = (
            match["classification"] if match and match.get("known")
            else "Fast mover (asteroid or nearby star)" if rate > 20
            else "Slow mover: brown dwarf or distant Solar System object"
        )
    elif kind == "brightened":
        classification = "Brightened source (variable or new)"
    else:
        classification = "Faded source (variable)"

    out = {
        "name": match["name"] if match else f"PX-{stable_seed(round(c_ra, 4), round(c_dec, 4)) % 9000 + 1000}",
        "ra": c_ra,
        "dec": c_dec,
        "shift_arcsec": round(shift_arcsec, 2),
        "shift_angle_deg": round(pa, 1) if pa is not None else None,
        "peak_flux": round(peak, 4),
        "sigma": round(snr, 1),
        "channels_detected": 1,
        "simbad_match": match.get("simbad") if match and match.get("known") else None,
        "classification": classification,
        "kind": kind,
        "offset_x_px": round(x - size / 2, 2),
        "offset_y_px": round(y - size / 2, 2),
        "interestingness": round(min(1.0, snr / 15.0), 3),
    }
    if match:
        out["id"] = match["id"]
    return out


def _diff_to_png(diff: np.ndarray) -> str:
    """
    Render a difference image: teal where flux appeared (epoch B),
    amber where it disappeared (epoch A), dark elsewhere.
    """
    sigma = _robust_sigma(diff)
    norm = np.clip(diff / (6 * sigma), -1, 1)
    pos = np.clip(norm, 0, 1)[..., None]
    neg = np.clip(-norm, 0, 1)[..., None]
    background = np.array([6, 11, 24], dtype=np.float64)
    teal = np.array([45, 212, 191], dtype=np.float64)
    amber = np.array([245, 180, 60], dtype=np.float64)
    rgb = background + pos * (teal - background) + neg * (amber - background)
    img = Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), mode="RGB")
    buf = io.BytesIO()
    img.save(buf, format="PNG", optimize=True)
    return base64.b64encode(buf.getvalue()).decode("ascii")
