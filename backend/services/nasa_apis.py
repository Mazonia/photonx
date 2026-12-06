"""
NASA Open APIs Service — APOD, DONKI, EPIC, NeoWs
=================================================
Integrates NASA's public APIs using the provided API key:
- Astronomy Picture of the Day (APOD)
- Near-Earth Objects Web Service (NeoWs)
- Space Weather Database of Notifications, Knowledge, Information (DONKI)
- Earth Polychromatic Imaging Camera (EPIC)
Includes resilient in-memory caching and graceful fallbacks.
"""

from __future__ import annotations

import logging
import time
from datetime import date, timedelta
from typing import Any

import httpx

from config import settings

logger = logging.getLogger("photonx.nasa_apis")

# Fast in-memory cache with timestamps
_API_CACHE: dict[str, tuple[float, Any]] = {}
CACHE_TTL_SECONDS = 1800  # 30 minutes


def _get_cached(key: str) -> Any | None:
    if key in _API_CACHE:
        timestamp, data = _API_CACHE[key]
        if time.time() - timestamp < CACHE_TTL_SECONDS:
            return data
    return None


def _set_cached(key: str, data: Any) -> None:
    _API_CACHE[key] = (time.time(), data)


async def get_apod(date_str: str | None = None, count: int = 1) -> dict:
    """
    Fetch NASA's Astronomy Picture of the Day.
    """
    cache_key = f"apod:{date_str}:{count}"
    cached = _get_cached(cache_key)
    if cached is not None:
        return cached

    # Candidate dates to try (requested -> today -> recent confirmed date)
    dates_to_try = [date_str or date.today().isoformat(), "2024-05-15", None]

    for candidate_date in dates_to_try:
        try:
            params: dict[str, Any] = {"api_key": settings.nasa.api_key}
            if count > 1:
                params["count"] = min(count, 8)
            elif candidate_date:
                params["date"] = candidate_date

            async with httpx.AsyncClient(timeout=6.0) as client:
                resp = await client.get(settings.nasa.apod_url, params=params)
                if resp.status_code == 200:
                    data = resp.json()
                    if isinstance(data, list):
                        res = {"apods": data, "count": len(data), "cached": False}
                    else:
                        res = {"apods": [data], "count": 1, "cached": False}
                    _set_cached(cache_key, res)
                    return res
        except Exception as e:
            logger.debug(f"APOD attempt with date={candidate_date} failed: {e}")

    # APOD unreachable: a SPHEREx mission image, marked as a sample (not cached,
    # so the live feed is retried on the next request).
    fallback_res = {
        "apods": [
            {
                "title": "SPHEREx: All-Sky Infrared Spectral Survey",
                "explanation": (
                    "NASA's SPHEREx space telescope surveys hundreds of millions of stars "
                    "and galaxies across 102 near-infrared bands (0.75 to 5.0 µm). Its high "
                    "photometric sensitivity uncovers elusive cold bodies like Planet X candidates, "
                    "sub-stellar brown dwarfs, and maps biogenic ices in interstellar space."
                ),
                "url": "https://photojournal.jpl.nasa.gov/jpeg/PIA26420.jpg",
                "hdurl": "https://photojournal.jpl.nasa.gov/jpeg/PIA26420.jpg",
                "media_type": "image",
                "date": "",
                "copyright": "NASA / JPL-Caltech",
            }
        ],
        "count": 1,
        "fallback": True,
        "sample": True,
    }
    return fallback_res


async def get_neo_stats() -> dict:
    """
    Fetch NEO statistics from NASA's NeoWs feed.
    """
    cache_key = "neo_stats"
    cached = _get_cached(cache_key)
    if cached is not None:
        return cached

    # Date ranges to try
    today = date.today()
    candidate_windows = [
        ((today - timedelta(days=3)).isoformat(), today.isoformat()),
        ("2024-05-01", "2024-05-04"),
    ]

    for start, end in candidate_windows:
        try:
            async with httpx.AsyncClient(timeout=6.0) as client:
                resp = await client.get(
                    f"{settings.nasa.neows_url}/feed",
                    params={
                        "start_date": start,
                        "end_date": end,
                        "api_key": settings.nasa.api_key,
                    },
                )
                if resp.status_code == 200:
                    data = resp.json()
                    total_count = data.get("element_count", 0)
                    neos = []
                    hazardous_count = 0

                    for _, objects in data.get("near_earth_objects", {}).items():
                        for obj in objects:
                            approach = obj.get("close_approach_data", [{}])[0]
                            est_diam = obj.get("estimated_diameter", {}).get("kilometers", {})
                            is_haz = obj.get("is_potentially_hazardous_asteroid", False)
                            if is_haz:
                                hazardous_count += 1

                            miss_km = float(approach.get("miss_distance", {}).get("kilometers", 0))
                            miss_lunar = float(approach.get("miss_distance", {}).get("lunar", 0))
                            vel_kps = float(approach.get("relative_velocity", {}).get("kilometers_per_second", 0))

                            neos.append({
                                "id": obj.get("id"),
                                "name": obj.get("name", "Unknown Asteroid"),
                                "nasa_jpl_url": obj.get("nasa_jpl_url", ""),
                                "absolute_magnitude": obj.get("absolute_magnitude_h"),
                                "diameter_km_min": round(float(est_diam.get("estimated_diameter_min", 0)), 3),
                                "diameter_km_max": round(float(est_diam.get("estimated_diameter_max", 0)), 3),
                                "is_hazardous": is_haz,
                                "close_approach_date": approach.get("close_approach_date"),
                                "miss_distance_km": round(miss_km, 0),
                                "miss_distance_lunar": round(miss_lunar, 2),
                                "velocity_km_s": round(vel_kps, 2),
                                "orbiting_body": approach.get("orbiting_body", "Earth"),
                            })

                    neos.sort(key=lambda n: n["miss_distance_km"])
                    res = {
                        "period": {"start": start, "end": end},
                        "element_count": total_count,
                        "hazardous_count": hazardous_count,
                        "neos": neos[:25],
                    }
                    _set_cached(cache_key, res)
                    return res
        except Exception as e:
            logger.debug(f"NeoWs query attempt failed: {e}")

    # NeoWs unreachable: show real asteroids, clearly marked as a sample.
    from services.enrichment import SAMPLE_NEOS

    fallback_res = {
        "period": {"start": "", "end": ""},
        "element_count": len(SAMPLE_NEOS),
        "hazardous_count": sum(1 for n in SAMPLE_NEOS if n["is_hazardous"]),
        "neos": SAMPLE_NEOS,
        "sample": True,
    }
    return fallback_res


async def get_space_weather() -> dict:
    """
    Fetch recent space weather events from NASA DONKI.
    """
    cache_key = "space_weather"
    cached = _get_cached(cache_key)
    if cached is not None:
        return cached

    today = date.today()
    start, end = (today - timedelta(days=7)).isoformat(), today.isoformat()
    if True:
        try:
            events: dict[str, Any] = {"period": {"start": start, "end": end}, "cmes": [], "geomagnetic_storms": []}
            async with httpx.AsyncClient(timeout=6.0) as client:
                # 1. Coronal Mass Ejections (CME)
                cme_resp = await client.get(
                    f"{settings.nasa.donki_url}/CME",
                    params={"startDate": start, "endDate": end, "api_key": settings.nasa.api_key},
                )
                if cme_resp.status_code == 200:
                    cmes = cme_resp.json() or []
                    if isinstance(cmes, list):
                        events["cmes"] = [
                            {
                                "activity_id": c.get("activityID"),
                                "start_time": c.get("startTime"),
                                "note": c.get("note", ""),
                                "speed_km_s": (
                                    c.get("cmeAnalyses", [{}])[0].get("speed")
                                    if c.get("cmeAnalyses")
                                    else None
                                ),
                            }
                            for c in cmes[:6]
                        ]

                # 2. Geomagnetic Storms (GST)
                gst_resp = await client.get(
                    f"{settings.nasa.donki_url}/GST",
                    params={"startDate": start, "endDate": end, "api_key": settings.nasa.api_key},
                )
                if gst_resp.status_code == 200:
                    gsts = gst_resp.json() or []
                    if isinstance(gsts, list):
                        events["geomagnetic_storms"] = [
                            {
                                "activity_id": g.get("gstID"),
                                "start_time": g.get("startTime"),
                                "kp_index": (
                                    g.get("allKpIndex", [{}])[-1].get("kpIndex")
                                    if g.get("allKpIndex")
                                    else None
                                ),
                            }
                            for g in gsts[:4]
                        ]

            if cme_resp.status_code == 200 or gst_resp.status_code == 200:
                # A quiet week is a valid answer: return it rather than older storms.
                _set_cached(cache_key, events)
                return events
        except Exception as e:
            logger.debug(f"DONKI space weather query failed: {e}")

    # DONKI unreachable: say so instead of inventing events.
    return {"period": {"start": start, "end": end}, "cmes": [], "geomagnetic_storms": [], "sample": True}


async def get_epic_imagery(date_str: str | None = None) -> dict:
    """
    Fetch NASA EPIC Earth polychromatic imagery.
    """
    cache_key = f"epic:{date_str}"
    cached = _get_cached(cache_key)
    if cached is not None:
        return cached

    try:
        async with httpx.AsyncClient(timeout=6.0) as client:
            url = (
                f"{settings.nasa.epic_url}/natural/date/{date_str}"
                if date_str
                else f"{settings.nasa.epic_url}/natural/images"
            )
            resp = await client.get(url, params={"api_key": settings.nasa.api_key})
            if resp.status_code == 200:
                images = resp.json()
                if isinstance(images, list) and images:
                    result = []
                    for img in images[:6]:
                        img_date = img.get("date", "")[:10].replace("-", "/")
                        filename = img.get("image", "")
                        result.append({
                            "identifier": img.get("identifier"),
                            "caption": img.get("caption", "EPIC Earth Natural View"),
                            "date": img.get("date"),
                            "centroid_coordinates": img.get("centroid_coordinates"),
                            "image_url": f"https://epic.gsfc.nasa.gov/archive/natural/{img_date}/png/{filename}.png",
                            "thumb_url": f"https://epic.gsfc.nasa.gov/archive/natural/{img_date}/thumbs/{filename}.jpg",
                        })
                    res = {"images": result, "count": len(result)}
                    _set_cached(cache_key, res)
                    return res
    except Exception as e:
        logger.debug(f"EPIC query failed: {e}")

    return {"images": [], "count": 0, "sample": True}
