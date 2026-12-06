"""
Observability Service — Weather, Atmospheric Seeing & Celestial Observability
=============================================================================
Combines OpenWeather, Meteomatics, and Open-Meteo astronomical meteorology
to determine real-time sky conditions, atmospheric transparency, seeing
quality (arcsec), airmass, and optimal observation windows.
"""

from __future__ import annotations

import logging
import math
from datetime import datetime, timezone

import httpx

from config import settings

logger = logging.getLogger("photonx.observability")


async def check_observability(
    ra: float,
    dec: float,
    observer_lat: float = 0.0,
    observer_lon: float = 0.0,
) -> dict:
    """
    Check if a sky position is observable tonight from a given location.

    Combines:
    - Multi-provider meteorological telemetry (OpenWeather, Meteomatics, Open-Meteo)
    - Celestial altitude and airmass calculation: X = 1 / sin(alt)
    - Moon phase and angular illumination calculation
    - Atmospheric seeing estimation (arcsec) and transparency rating

    Args:
        ra, dec: Target celestial coordinates in degrees (J2000)
        observer_lat, observer_lon: Observer's geographic coordinates

    Returns:
        Structured dictionary with comprehensive observability assessment
    """
    now = datetime.now(timezone.utc)
    weather_data = await _get_weather(observer_lat, observer_lon)
    altitude = _calculate_altitude(ra, dec, observer_lat, observer_lon, now)
    sun_alt = _sun_altitude(observer_lat, observer_lon, now)
    sky_state = _sky_state(sun_alt)
    moon = _estimate_moon_phase(now)

    has_weather = weather_data is not None
    weather_data = weather_data or {}
    cloud_cover = weather_data.get("cloud_cover_pct")
    visibility_km = weather_data.get("visibility_km")
    humidity = weather_data.get("humidity_pct")
    wind_speed = weather_data.get("wind_speed_ms")

    airmass = _airmass(altitude)

    # Rough seeing estimate: ~1.2" at zenith, worse with airmass, wind and humidity.
    seeing_arcsec = None
    if airmass is not None:
        seeing_arcsec = round(
            max(0.8, min(4.5, 1.2 * airmass ** 0.6 + (wind_speed or 2.5) * 0.08 + (humidity or 50) * 0.005)), 2
        )

    transparency_pct = None
    if cloud_cover is not None:
        transparency_pct = max(5, min(99, int((100 - cloud_cover) * (0.95 if altitude > 25 else 0.70))))

    is_night = sun_alt < -12.0  # nautical twilight over
    is_above_horizon = altitude > 10.0  # minimum useful altitude
    is_clear = cloud_cover is None or cloud_cover < 50
    is_visible = visibility_km is None or visibility_km > 5.0
    is_observable = is_night and is_above_horizon and is_clear and is_visible

    recommendation = _generate_recommendation(
        altitude, airmass, sun_alt, sky_state, cloud_cover, moon, seeing_arcsec, has_weather
    )

    return {
        "position": {"ra": ra, "dec": dec},
        "observer_lat": observer_lat,
        "observer_lon": observer_lon,
        "computed_at": now.isoformat(timespec="seconds"),
        "provider": weather_data.get("provider", "Ephemeris only (no weather provider reachable)"),
        "weather": {
            "temperature_c": weather_data.get("temperature_c"),
            "humidity_pct": humidity,
            "description": weather_data.get("description", "weather unavailable"),
            "wind_speed_ms": wind_speed,
        },
        "cloud_cover_pct": cloud_cover,
        "visibility_km": round(visibility_km, 1) if visibility_km is not None else None,
        "target_altitude_deg": round(altitude, 1),
        "sun_altitude_deg": round(sun_alt, 1),
        "sky_state": sky_state,
        "airmass": airmass,
        "seeing_arcsec": seeing_arcsec,
        "transparency_pct": transparency_pct,
        "moon_phase": moon["label"],
        "moon_illumination_pct": moon["illumination_pct"],
        "is_night": is_night,
        "is_observable": is_observable,
        "recommendation": recommendation,
    }


async def _get_weather(lat: float, lon: float) -> dict | None:
    """
    Fetch live weather using prioritized provider chain:
    1. Meteomatics (if credentials configured in environment)
    2. OpenWeather (using API key)
    3. Open-Meteo (open astronomical API fallback)
    Returns None when no provider answers: the verdict then relies on the
    ephemeris alone instead of on made-up weather.
    """
    # 1. Try Meteomatics if user provided credentials
    if settings.meteomatics.username and settings.meteomatics.password:
        meteomatics_data = await _query_meteomatics(lat, lon)
        if meteomatics_data:
            return meteomatics_data

    # 2. Try OpenWeather API
    if settings.openweather.weather_key:
        try:
            async with httpx.AsyncClient(timeout=settings.openweather.timeout_seconds) as client:
                resp = await client.get(
                    f"{settings.openweather.base_url}/weather",
                    params={
                        "lat": lat,
                        "lon": lon,
                        "appid": settings.openweather.weather_key,
                        "units": "metric",
                    },
                )
                if resp.status_code == 200:
                    data = resp.json()
                    clouds = data.get("clouds", {}).get("all", 25)
                    vis_m = data.get("visibility", 10000)
                    return {
                        "provider": "OpenWeather API",
                        "temperature_c": data.get("main", {}).get("temp", 18.0),
                        "humidity_pct": data.get("main", {}).get("humidity", 50),
                        "description": data.get("weather", [{}])[0].get("description", "clear sky"),
                        "wind_speed_ms": data.get("wind", {}).get("speed", 3.0),
                        "cloud_cover_pct": clouds,
                        "visibility_km": vis_m / 1000.0,
                    }
                logger.warning(f"OpenWeather returned status {resp.status_code}")
        except Exception as e:
            logger.warning(f"OpenWeather query failed: {e}")

    # 3. Try Open-Meteo (Keyless astronomical weather service)
    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            resp = await client.get(
                settings.meteomatics.open_meteo_url,
                params={
                    "latitude": lat,
                    "longitude": lon,
                    "current": "temperature_2m,relative_humidity_2m,cloud_cover,visibility,wind_speed_10m",
                },
            )
            if resp.status_code == 200:
                current = resp.json().get("current", {})
                clouds = current.get("cloud_cover", 20)
                vis_m = current.get("visibility", 10000)
                wind_kmh = current.get("wind_speed_10m", 10.0)
                return {
                    "provider": "Open-Meteo Astronomical",
                    "temperature_c": current.get("temperature_2m", 16.0),
                    "humidity_pct": current.get("relative_humidity_2m", 50),
                    "description": "clear sky" if clouds < 30 else "partly cloudy" if clouds < 70 else "overcast",
                    "wind_speed_ms": round(wind_kmh / 3.6, 1),
                    "cloud_cover_pct": clouds,
                    "visibility_km": round(vis_m / 1000.0, 1),
                }
    except Exception as e:
        logger.warning(f"Open-Meteo query failed: {e}")

    return None


async def _query_meteomatics(lat: float, lon: float) -> dict | None:
    """Query Meteomatics API with Basic Auth."""
    try:
        now_str = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        url = f"{settings.meteomatics.api_url}/{now_str}/t_2m:C,total_cloud_cover:octas,visibility:m,wind_speed_10m:ms/{lat},{lon}/json"
        async with httpx.AsyncClient(timeout=settings.meteomatics.timeout_seconds) as client:
            resp = await client.get(
                url,
                auth=(settings.meteomatics.username, settings.meteomatics.password),
            )
            if resp.status_code == 200:
                data = resp.json()
                temp = 15.0
                cloud_pct = 20
                vis_km = 10.0
                wind = 3.0
                for item in data.get("data", []):
                    param = item.get("parameter", "")
                    val = item.get("coordinates", [{}])[0].get("dates", [{}])[0].get("value", 0)
                    if "t_2m" in param:
                        temp = float(val)
                    elif "total_cloud_cover" in param:
                        cloud_pct = int((float(val) / 8.0) * 100)
                    elif "visibility" in param:
                        vis_km = float(val) / 1000.0
                    elif "wind_speed" in param:
                        wind = float(val)

                return {
                    "provider": "Meteomatics High-Resolution",
                    "temperature_c": temp,
                    "humidity_pct": None,
                    "description": "clear sky" if cloud_pct < 30 else "partly cloudy" if cloud_pct < 70 else "overcast",
                    "wind_speed_ms": wind,
                    "cloud_cover_pct": cloud_pct,
                    "visibility_km": vis_km,
                }
    except Exception as e:
        logger.warning(f"Meteomatics query failed: {e}")
    return None


def _days_since_j2000(now: datetime) -> float:
    j2000 = datetime(2000, 1, 1, 12, 0, 0, tzinfo=timezone.utc)
    return (now - j2000).total_seconds() / 86400.0


def _local_sidereal_deg(lon: float, now: datetime) -> float:
    return (280.46061837 + 360.98564736629 * _days_since_j2000(now) + lon) % 360


def _altitude(ra: float, dec: float, lat: float, lon: float, now: datetime) -> float:
    ha = math.radians(_local_sidereal_deg(lon, now) - ra)
    dec_rad, lat_rad = math.radians(dec), math.radians(lat)
    sin_alt = math.sin(dec_rad) * math.sin(lat_rad) + math.cos(dec_rad) * math.cos(lat_rad) * math.cos(ha)
    return math.degrees(math.asin(max(-1.0, min(1.0, sin_alt))))


def _calculate_altitude(ra: float, dec: float, lat: float, lon: float, now: datetime | None = None) -> float:
    """Topocentric altitude (degrees) of a J2000 position, ignoring refraction and precession."""
    return _altitude(ra, dec, lat, lon, now or datetime.now(timezone.utc))


def _sun_position(now: datetime) -> tuple[float, float]:
    """Low-precision solar RA/Dec in degrees (Astronomical Almanac, ~0.01° accuracy)."""
    n = _days_since_j2000(now)
    mean_lon = (280.460 + 0.9856474 * n) % 360
    g = math.radians((357.528 + 0.9856003 * n) % 360)
    ecl_lon = math.radians(mean_lon + 1.915 * math.sin(g) + 0.020 * math.sin(2 * g))
    eps = math.radians(23.439 - 0.0000004 * n)
    ra = math.degrees(math.atan2(math.cos(eps) * math.sin(ecl_lon), math.cos(ecl_lon))) % 360
    dec = math.degrees(math.asin(math.sin(eps) * math.sin(ecl_lon)))
    return ra, dec


def _sun_altitude(lat: float, lon: float, now: datetime | None = None) -> float:
    now = now or datetime.now(timezone.utc)
    sun_ra, sun_dec = _sun_position(now)
    return _altitude(sun_ra, sun_dec, lat, lon, now)


def _sky_state(sun_alt: float) -> str:
    if sun_alt > -0.833:
        return "day"
    if sun_alt > -6:
        return "civil twilight"
    if sun_alt > -12:
        return "nautical twilight"
    if sun_alt > -18:
        return "astronomical twilight"
    return "night"


def _airmass(altitude: float) -> float | None:
    """Pickering (2002) airmass; None when the target is within 3° of the horizon."""
    if altitude <= 3.0:
        return None
    x = 1.0 / (math.sin(math.radians(altitude)) + 0.50572 * (altitude + 6.07995) ** -1.6364)
    return round(min(x, 12.0), 2)


def _estimate_moon_phase(now: datetime | None = None) -> dict:
    """Estimate moon phase and illumination percentage from the mean synodic month."""
    now = now or datetime.now(timezone.utc)
    ref = datetime(2000, 1, 6, 18, 14, 0, tzinfo=timezone.utc)
    days = (now - ref).total_seconds() / 86400.0
    phase = (days % 29.530588853) / 29.530588853

    # Illumination: 0 at new moon, 1 at full moon
    illum = int((1.0 - math.cos(phase * 2 * math.pi)) * 50)

    if phase < 0.03 or phase > 0.97:
        label = "New Moon"
    elif phase < 0.22:
        label = "Waxing Crescent"
    elif phase < 0.28:
        label = "First Quarter"
    elif phase < 0.47:
        label = "Waxing Gibbous"
    elif phase < 0.53:
        label = "Full Moon"
    elif phase < 0.72:
        label = "Waning Gibbous"
    elif phase < 0.78:
        label = "Last Quarter"
    else:
        label = "Waning Crescent"

    return {"label": label, "illumination_pct": illum}


def _generate_recommendation(
    altitude: float,
    airmass: float | None,
    sun_alt: float,
    sky_state: str,
    cloud_cover: float | None,
    moon: dict,
    seeing: float | None,
    has_weather: bool,
) -> str:
    """Plain-language advice for a ground-based follow-up observation."""
    if sun_alt >= -12:
        return f"The Sun is at {sun_alt:.0f}° ({sky_state}). Wait until it is 12° below the horizon."
    if altitude < 0:
        return f"Target is {abs(altitude):.1f}° below the horizon. Try again when it rises."
    if altitude < 10:
        return f"Target is only {altitude:.1f}° up, so extinction is heavy. Wait for it to climb."
    if cloud_cover is not None and cloud_cover > 80:
        return f"Overcast ({cloud_cover:.0f}% cloud). Ground follow-up is unlikely tonight; SPHEREx data are unaffected."
    if cloud_cover is not None and cloud_cover > 40:
        return f"Broken cloud ({cloud_cover:.0f}%). Look for gaps: target at {altitude:.1f}°, airmass {airmass}."
    weather_note = "" if has_weather else " Weather unknown; check a local forecast."
    if moon["illumination_pct"] > 80:
        return f"Target at {altitude:.1f}° (airmass {airmass}), but the bright Moon will wash out faint sources.{weather_note}"
    return f"Good window: target at {altitude:.1f}°, airmass {airmass}, estimated seeing {seeing}\".{weather_note}"
