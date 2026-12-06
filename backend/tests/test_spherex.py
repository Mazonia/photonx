import json
import re
from pathlib import Path

from services.spherex import (
    CHANNEL_COUNT,
    SPHEREX_WAVELENGTHS,
    channel_to_band,
    channel_to_wavelength,
    epoch_delta_months,
    nearest_channel,
    stable_seed,
    wrap_ra,
)

FRONTEND_SPHEREX = Path(__file__).resolve().parents[2] / "frontend" / "src" / "lib" / "spherex.js"


def test_grid_has_102_increasing_channels():
    assert CHANNEL_COUNT == 102
    assert all(a < b for a, b in zip(SPHEREX_WAVELENGTHS, SPHEREX_WAVELENGTHS[1:]))
    assert 0.75 < SPHEREX_WAVELENGTHS[0] < 0.77
    assert 4.97 < SPHEREX_WAVELENGTHS[-1] < 5.0


def test_band_boundaries():
    assert channel_to_band(0)["band"] == 1
    assert channel_to_band(16)["band"] == 1
    assert channel_to_band(17)["band"] == 2
    assert channel_to_band(101) == {"band": 6, "min_um": 4.42, "max_um": 5.0, "resolving_power": 130}


def test_default_channel_matches_frontend():
    # The frontend defaults to the channel nearest 2.3 µm (CO band head).
    assert nearest_channel(2.3) == 48
    assert abs(channel_to_wavelength(48) - 2.275) < 0.01


def test_band_table_matches_frontend():
    """The frontend and backend must agree on the instrument definition."""
    src = FRONTEND_SPHEREX.read_text(encoding="utf-8")
    js_bands = re.findall(r"band:\s*(\d)[^}]*?min:\s*([\d.]+)[^}]*?max:\s*([\d.]+)[^}]*?R:\s*(\d+)", src)
    assert len(js_bands) == 6, "could not parse SPHEREX_BANDS from spherex.js"
    from services.spherex import SPHEREX_BANDS

    assert [(int(b), float(lo), float(hi), int(r)) for b, lo, hi, r in js_bands] == list(SPHEREX_BANDS)


def test_out_of_range_channels_are_clamped():
    assert channel_to_wavelength(-5) == SPHEREX_WAVELENGTHS[0]
    assert channel_to_wavelength(500) == SPHEREX_WAVELENGTHS[-1]


def test_stable_seed_is_deterministic():
    assert stable_seed("a", 1.5, 2) == stable_seed("a", 1.5, 2)
    assert stable_seed("a", 1.5, 2) != stable_seed("a", 1.5, 3)


def test_epoch_delta_and_ra_wrap():
    assert round(epoch_delta_months("2025-W18", "2025-W44")) == 6
    assert round(epoch_delta_months("2025-W18", "2026-W44")) == 18
    assert epoch_delta_months("bad", "2025-W18") == 6.0
    assert wrap_ra(-1.0) == 359.0
    assert wrap_ra(361.0) == 1.0


def test_featured_targets_file_is_valid():
    data = json.loads((Path(__file__).resolve().parents[1] / "data" / "featured_targets.json").read_text(encoding="utf-8"))
    assert len(data) >= 10
    for t in data:
        assert 0 <= t["ra"] < 360 and -90 <= t["dec"] <= 90
        assert t["name"] and t["description"] and t["category"]
