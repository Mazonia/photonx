"""
SPHEREx instrument constants shared by every service.

SPHEREx records 0.75-5.0 µm spectra with six linear variable filter bands,
each sampled by 17 channels (102 channels in total). Channel centres are
log-spaced inside each band:

    λ_i = λ_min · (λ_max / λ_min) ** ((i + 0.5) / 17)

Keep this table in sync with ``frontend/src/lib/spherex.js``.
"""

from __future__ import annotations

import math
import zlib

CHANNELS_PER_BAND = 17

# (band number, min µm, max µm, resolving power R = λ/Δλ)
SPHEREX_BANDS: tuple[tuple[int, float, float, int], ...] = (
    (1, 0.75, 1.09, 39),
    (2, 1.10, 1.62, 41),
    (3, 1.63, 2.41, 41),
    (4, 2.42, 3.82, 35),
    (5, 3.83, 4.41, 112),
    (6, 4.42, 5.00, 130),
)


def _build_grid() -> tuple[float, ...]:
    grid: list[float] = []
    for _band, lo, hi, _r in SPHEREX_BANDS:
        for i in range(CHANNELS_PER_BAND):
            grid.append(round(lo * (hi / lo) ** ((i + 0.5) / CHANNELS_PER_BAND), 4))
    return tuple(grid)


SPHEREX_WAVELENGTHS: tuple[float, ...] = _build_grid()
CHANNEL_COUNT = len(SPHEREX_WAVELENGTHS)  # 102


def clamp_channel(channel: int) -> int:
    """Clamp a channel index into 0..101."""
    return max(0, min(CHANNEL_COUNT - 1, int(channel)))


def channel_to_wavelength(channel: int) -> float:
    """Centre wavelength in µm of a SPHEREx channel (0-101)."""
    return SPHEREX_WAVELENGTHS[clamp_channel(channel)]


def channel_to_band(channel: int) -> dict:
    """Band metadata for a channel: number, wavelength range and resolving power."""
    band, lo, hi, r = SPHEREX_BANDS[clamp_channel(channel) // CHANNELS_PER_BAND]
    return {"band": band, "min_um": lo, "max_um": hi, "resolving_power": r}


def nearest_channel(wavelength_um: float) -> int:
    """Channel whose centre is closest to the given wavelength."""
    return min(range(CHANNEL_COUNT), key=lambda i: abs(SPHEREX_WAVELENGTHS[i] - wavelength_um))


def stable_seed(*parts: object) -> int:
    """
    Deterministic 32-bit seed from arbitrary values.

    Python's built-in ``hash()`` of a string changes between processes
    (PYTHONHASHSEED), which made synthetic images differ from one server
    restart to the next. CRC32 of the joined parts is stable everywhere.
    """
    key = "|".join(f"{p:.5f}" if isinstance(p, float) else str(p) for p in parts)
    return zlib.crc32(key.encode("utf-8"))


def epoch_delta_months(epoch_a: str, epoch_b: str) -> float:
    """Months between two ``YYYY-Www`` epoch labels (absolute value, defaults to 6)."""

    def weeks(label: str) -> float | None:
        try:
            year, week = label.upper().split("-W")
            return int(year) * 52.1775 + int(week)
        except (ValueError, AttributeError):
            return None

    a, b = weeks(epoch_a), weeks(epoch_b)
    if a is None or b is None:
        return 6.0
    return abs(b - a) * 12 / 52.1775


def wrap_ra(ra: float) -> float:
    """Wrap a right ascension into [0, 360)."""
    return math.fmod(math.fmod(ra, 360.0) + 360.0, 360.0)
