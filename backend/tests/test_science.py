import asyncio
import math
from datetime import datetime, timezone

import numpy as np
import pytest

from services.diff_engine import _detect_movers, _position_angle, compute_diff
from services.fits_processor import _field_catalogue, render_field
from services.observability import _airmass, _sky_state, _sun_altitude, _sun_position


def run(coro):
    return asyncio.run(coro)


def by_name(result, name):
    return next(c for c in result["candidates"] if c["name"] == name)


def test_static_stars_cancel_between_epochs():
    a = render_field(120.0, 10.0, 48, noise_key="A")
    b = render_field(120.0, 10.0, 48, noise_key="B")
    diff = b - a
    # Only noise should remain: well below the brightness of the stars themselves.
    assert np.abs(diff).max() < 0.25 * a.max()


def test_same_field_same_stars_across_channels():
    # Relative brightness changes with wavelength (hot stars fade toward 5 µm),
    # but every catalogue star sits on the same pixel in every channel.
    stars = _field_catalogue(120.0, 10.0, 128)
    x, y, _, _ = max(stars, key=lambda s: s[2])
    for channel in (5, 48, 95):
        img = render_field(120.0, 10.0, channel)
        assert img[int(round(y)), int(round(x))] > np.median(img) + 0.05


@pytest.mark.parametrize(
    "name, ra, dec, expected_arcsec, expected_pa",
    [
        # 6-month shifts from catalogue proper motions.
        ("Barnard's Star", 269.4521, 4.6933, 5.20, 355.6),
        ("WISE 0855-0714", 133.7933, -7.2451, 4.07, 274.8),
        ("Proxima Centauri", 217.4289, -62.6795, 1.93, 281.5),
    ],
)
def test_benchmark_movers_are_recovered(name, ra, dec, expected_arcsec, expected_pa):
    result = run(compute_diff(ra, dec, "2025-W18", "2025-W44", 48, 3.0))
    c = by_name(result, name)
    assert c["kind"] == "mover"
    assert c["shift_arcsec"] == pytest.approx(expected_arcsec, rel=0.15)
    # Position angle within 5°, measured north through east.
    assert abs((c["shift_angle_deg"] - expected_pa + 180) % 360 - 180) < 5
    assert c["simbad_match"]


def test_longer_baseline_means_larger_shift():
    six = by_name(run(compute_diff(269.4521, 4.6933, "2025-W18", "2025-W44", 48, 3.0)), "Barnard's Star")
    eighteen = by_name(run(compute_diff(269.4521, 4.6933, "2025-W18", "2026-W44", 48, 3.0)), "Barnard's Star")
    assert eighteen["shift_arcsec"] == pytest.approx(3 * six["shift_arcsec"], rel=0.1)


def test_identical_epochs_have_no_candidates():
    result = run(compute_diff(10.0, 10.0, "2025-W18", "2025-W18", 48, 3.0))
    assert result["candidates"] == []
    assert result["baseline_months"] == 0


def test_higher_threshold_never_adds_candidates():
    low = run(compute_diff(10.0, 20.0, "2025-W18", "2025-W44", 48, 2.0))
    high = run(compute_diff(10.0, 20.0, "2025-W18", "2025-W44", 48, 8.0))
    assert len(high["candidates"]) <= len(low["candidates"])
    assert all(c["sigma"] >= 8.0 * 0.99 for c in high["candidates"])


def test_pure_noise_gives_no_detections():
    noise = np.random.default_rng(1).normal(0, 0.02, (128, 128))
    assert _detect_movers(noise, 0.0, 0.0, 5.0) == []


def test_position_angle_convention():
    assert _position_angle(0, 1) == pytest.approx(0)  # north
    assert _position_angle(1, 0) == pytest.approx(90)  # east
    assert _position_angle(0, -1) == pytest.approx(180)
    assert _position_angle(-1, 0) == pytest.approx(270)


def test_sun_position_at_june_solstice():
    _, dec = _sun_position(datetime(2026, 6, 21, 12, tzinfo=timezone.utc))
    assert dec == pytest.approx(23.44, abs=0.1)


def test_sun_altitude_day_and_night_in_accra():
    noon = _sun_altitude(5.6, -0.2, datetime(2026, 3, 20, 12, 10, tzinfo=timezone.utc))
    midnight = _sun_altitude(5.6, -0.2, datetime(2026, 3, 20, 0, 10, tzinfo=timezone.utc))
    assert noon > 75
    assert midnight < -75
    assert _sky_state(noon) == "day"
    assert _sky_state(midnight) == "night"


def test_airmass():
    assert _airmass(90) == pytest.approx(1.0, abs=0.01)
    assert _airmass(30) == pytest.approx(2.0, abs=0.02)
    assert _airmass(2) is None
    assert math.isfinite(_airmass(5))
