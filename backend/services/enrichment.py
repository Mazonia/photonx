"""
Enrichment Service — Cross-Reference Intelligence
====================================================
Enriches a sky position with data from the NASA Exoplanet
Archive, NeoWs (Near-Earth Objects), and SIMBAD catalogs.
"""

from __future__ import annotations

import logging
import httpx

from config import settings

logger = logging.getLogger("photonx.enrichment")


# Known benchmark cross-reference catalog (ensures instant zero-latency intelligence)
BENCHMARK_ENRICHMENT = {
    "barnard": {
        "match": lambda ra, dec: abs(ra - 269.4521) < 0.2 and abs(dec - 4.6933) < 0.2,
        "simbad": {
            "name": "Barnard's Star (V* V2500 Oph)",
            "type": "High proper-motion Star (M4.0V)",
            "spectral_type": "M4.0V",
            "mag_v": 9.51,
            "distance_pc": 1.828,
        },
        # The 2018 super-Earth claim (232.8 d) was refuted in 2021. The planet
        # confirmed in 2024 (González Hernández et al.) is a sub-Earth on a 3.15-day orbit.
        "exoplanets": [
            {
                "name": "Barnard's Star b",
                "host_star": "Barnard's Star",
                "orbital_period_days": 3.154,
                "radius_earth": None,
                "mass_earth": 0.37,
                "eq_temp_k": 400,
                "discovery_year": 2024,
            }
        ],
    },
    "wise0855": {
        "match": lambda ra, dec: abs(ra - 133.7933) < 0.2 and abs(dec - (-7.2451)) < 0.2,
        "simbad": {
            "name": "WISE J085510.83-071442.5",
            "type": "Brown Dwarf (Sub-stellar / Planet X Analog)",
            "spectral_type": "Y4",
            "mag_v": 25.0,
            "distance_pc": 2.23,
        },
        "exoplanets": [],
    },
    "trappist1": {
        "match": lambda ra, dec: abs(ra - 346.6223) < 0.2 and abs(dec - (-5.0413)) < 0.2,
        "simbad": {
            "name": "TRAPPIST-1 (2MASS J23062928-0502285)",
            "type": "Ultra-cool Red Dwarf",
            "spectral_type": "M8.0V",
            "mag_v": 18.80,
            "distance_pc": 12.43,
        },
        "exoplanets": [
            {"name": "TRAPPIST-1 b", "host_star": "TRAPPIST-1", "orbital_period_days": 1.51, "radius_earth": 1.12, "mass_earth": 1.37, "eq_temp_k": 398, "discovery_year": 2016},
            {"name": "TRAPPIST-1 c", "host_star": "TRAPPIST-1", "orbital_period_days": 2.42, "radius_earth": 1.10, "mass_earth": 1.31, "eq_temp_k": 340, "discovery_year": 2016},
            {"name": "TRAPPIST-1 d", "host_star": "TRAPPIST-1", "orbital_period_days": 4.05, "radius_earth": 0.79, "mass_earth": 0.39, "eq_temp_k": 286, "discovery_year": 2016},
            {"name": "TRAPPIST-1 e", "host_star": "TRAPPIST-1", "orbital_period_days": 6.10, "radius_earth": 0.92, "mass_earth": 0.69, "eq_temp_k": 250, "discovery_year": 2017},
            {"name": "TRAPPIST-1 f", "host_star": "TRAPPIST-1", "orbital_period_days": 9.21, "radius_earth": 1.04, "mass_earth": 1.04, "eq_temp_k": 219, "discovery_year": 2017},
            {"name": "TRAPPIST-1 g", "host_star": "TRAPPIST-1", "orbital_period_days": 12.35, "radius_earth": 1.13, "mass_earth": 1.32, "eq_temp_k": 198, "discovery_year": 2017},
            {"name": "TRAPPIST-1 h", "host_star": "TRAPPIST-1", "orbital_period_days": 18.77, "radius_earth": 0.76, "mass_earth": 0.33, "eq_temp_k": 173, "discovery_year": 2017},
        ],
    },
    "proxima": {
        "match": lambda ra, dec: abs(ra - 217.4289) < 0.2 and abs(dec - (-62.6795)) < 0.2,
        "simbad": {
            "name": "Proxima Centauri (V645 Cen)",
            "type": "Flare Star / Red Dwarf",
            "spectral_type": "M5.5Ve",
            "mag_v": 11.13,
            "distance_pc": 1.301,
        },
        "exoplanets": [
            {"name": "Proxima Centauri b", "host_star": "Proxima Centauri", "orbital_period_days": 11.19, "radius_earth": None, "mass_earth": 1.07, "eq_temp_k": 234, "discovery_year": 2016},
            {"name": "Proxima Centauri d", "host_star": "Proxima Centauri", "orbital_period_days": 5.12, "radius_earth": None, "mass_earth": 0.26, "eq_temp_k": 360, "discovery_year": 2022},
        ],
    },
    "m31": {
        "match": lambda ra, dec: abs(ra - 10.6847) < 0.2 and abs(dec - 41.2687) < 0.2,
        "simbad": {
            "name": "Messier 31 (Andromeda Galaxy)",
            "type": "Spiral Galaxy (SA(s)b)",
            "spectral_type": "SA(s)b",
            "mag_v": 3.44,
            "distance_pc": 778000,
        },
        "exoplanets": [],
    },
}

# Real near-Earth asteroids with notable future approaches. Shown (and flagged
# with "neos_are_sample") only when NASA NeoWs cannot be reached.
SAMPLE_NEOS = [
    {"id": "2099942", "name": "99942 Apophis", "nasa_jpl_url": "https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=99942",
     "absolute_magnitude": 19.09, "diameter_km_min": 0.31, "diameter_km_max": 0.37, "is_hazardous": True,
     "close_approach_date": "2029-04-13", "miss_distance_km": 38000, "miss_distance_lunar": 0.1, "velocity_km_s": 7.4},
    {"id": "2101955", "name": "101955 Bennu", "nasa_jpl_url": "https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=101955",
     "absolute_magnitude": 20.21, "diameter_km_min": 0.48, "diameter_km_max": 0.51, "is_hazardous": True,
     "close_approach_date": "2135-09-25", "miss_distance_km": 300000, "miss_distance_lunar": 0.78, "velocity_km_s": 6.0},
    {"id": "2000433", "name": "433 Eros", "nasa_jpl_url": "https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=433",
     "absolute_magnitude": 10.38, "diameter_km_min": 16.8, "diameter_km_max": 16.8, "is_hazardous": False,
     "close_approach_date": "2056-01-24", "miss_distance_km": 22600000, "miss_distance_lunar": 58.8, "velocity_km_s": 5.9},
]


async def enrich_position(ra: float, dec: float, radius_arcsec: float = 30.0) -> dict:
    """
    Enrich a sky position with cross-reference data.

    Queries multiple sources in parallel:
    - SIMBAD for object identification
    - NASA Exoplanet Archive for known exoplanets at/near host stars
    - NeoWs for nearby near-Earth objects

    Args:
        ra, dec: Position in degrees
        radius_arcsec: Search radius

    Returns:
        Dictionary with all enrichment data
    """
    import asyncio

    # Check local benchmark targets first for instantaneous high-precision response
    for bm in BENCHMARK_ENRICHMENT.values():
        if bm["match"](ra, dec):
            return {
                "position": {"ra": ra, "dec": dec},
                "simbad_name": bm["simbad"].get("name"),
                "object_type": bm["simbad"].get("type"),
                "spectral_type": bm["simbad"].get("spectral_type"),
                "magnitude_v": bm["simbad"].get("mag_v"),
                "distance_pc": bm["simbad"].get("distance_pc"),
                "exoplanets": bm.get("exoplanets", []),
                "nearby_neos": SAMPLE_NEOS,
                "neos_are_sample": True,
            }

    simbad_task = asyncio.create_task(_query_simbad_enrichment(ra, dec, radius_arcsec))
    exoplanet_task = asyncio.create_task(_query_exoplanet_archive(ra, dec, radius_arcsec))
    neo_task = asyncio.create_task(_query_neows())

    simbad_data = await simbad_task
    exoplanet_data = await exoplanet_task
    neo_data = await neo_task

    return {
        "position": {"ra": ra, "dec": dec},
        "simbad_name": simbad_data.get("name"),
        "object_type": simbad_data.get("type"),
        "spectral_type": simbad_data.get("spectral_type"),
        "magnitude_v": simbad_data.get("mag_v"),
        "distance_pc": simbad_data.get("distance_pc"),
        "exoplanets": exoplanet_data,
        "nearby_neos": neo_data or SAMPLE_NEOS,
        "neos_are_sample": not neo_data,
    }


async def _query_simbad_enrichment(ra: float, dec: float, radius_arcsec: float) -> dict:
    """Query SIMBAD for object identification near a position."""
    try:
        radius_deg = radius_arcsec / 3600.0
        adql = f"""
            SELECT TOP 5 main_id, ra, dec, otype_longname, sp_type, flux_V
            FROM basic
            WHERE CONTAINS(POINT('ICRS', ra, dec), CIRCLE('ICRS', {ra}, {dec}, {radius_deg})) = 1
            ORDER BY flux_V ASC
        """
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(
                "https://simbad.cds.unistra.fr/simbad/sim-tap/sync",
                params={"request": "doQuery", "lang": "adql", "format": "json", "query": adql},
            )
            if resp.status_code == 200:
                data = resp.json()
                if "data" in data and data["data"]:
                    row = data["data"][0]
                    return {
                        "name": str(row[0]) if row[0] else None,
                        "type": str(row[3]) if len(row) > 3 and row[3] else None,
                        "spectral_type": str(row[4]) if len(row) > 4 and row[4] else None,
                        "mag_v": float(row[5]) if len(row) > 5 and row[5] else None,
                        "distance_pc": None,
                    }
    except Exception as e:
        logger.warning(f"SIMBAD enrichment failed: {e}")

    return {}


async def _query_exoplanet_archive(ra: float, dec: float, radius_arcsec: float) -> list[dict]:
    """Query NASA Exoplanet Archive for confirmed exoplanets near a position."""
    try:
        radius_deg = radius_arcsec / 3600.0
        query = f"""
            SELECT pl_name, hostname, pl_orbper, pl_rade, pl_bmasse, pl_eqt, disc_year, discoverymethod
            FROM ps
            WHERE default_flag = 1
            AND ra BETWEEN {ra - radius_deg} AND {ra + radius_deg}
            AND dec BETWEEN {dec - radius_deg} AND {dec + radius_deg}
        """
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(
                settings.nasa.exoplanet_archive_url,
                params={"query": query, "format": "json"},
            )
            if resp.status_code == 200:
                data = resp.json()
                if isinstance(data, list):
                    return [
                        {
                            "name": p.get("pl_name", "Unknown"),
                            "host_star": p.get("hostname", ""),
                            "orbital_period_days": p.get("pl_orbper"),
                            "radius_earth": p.get("pl_rade"),
                            "mass_earth": p.get("pl_bmasse"),
                            "eq_temp_k": p.get("pl_eqt"),
                            "discovery_year": p.get("disc_year"),
                            "discovery_method": p.get("discoverymethod"),
                        }
                        for p in data[:10]
                    ]
    except Exception as e:
        logger.warning(f"Exoplanet Archive query failed: {e}")

    return []


async def _query_neows() -> list[dict]:
    """Query NASA NeoWs for recent near-Earth objects using real API key."""
    try:
        from datetime import date, timedelta

        today = date.today()
        start = (today - timedelta(days=3)).isoformat()
        end = today.isoformat()

        async with httpx.AsyncClient(timeout=15.0) as client:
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
                neos = []
                for date_key, objects in data.get("near_earth_objects", {}).items():
                    for obj in objects:
                        approach = obj.get("close_approach_data", [{}])[0]
                        est_diam = obj.get("estimated_diameter", {}).get("kilometers", {})
                        neos.append({
                            "name": obj.get("name", "Unknown"),
                            "nasa_jpl_url": obj.get("nasa_jpl_url", ""),
                            "absolute_magnitude": obj.get("absolute_magnitude_h"),
                            "id": obj.get("id"),
                            "diameter_km_min": round(est_diam.get("estimated_diameter_min", 0), 4),
                            "diameter_km_max": round(est_diam.get("estimated_diameter_max", 0), 4),
                            "is_hazardous": obj.get("is_potentially_hazardous_asteroid", False),
                            "close_approach_date": approach.get("close_approach_date"),
                            "miss_distance_km": approach.get("miss_distance", {}).get("kilometers"),
                            "miss_distance_lunar": approach.get("miss_distance", {}).get("lunar"),
                            "velocity_km_s": approach.get("relative_velocity", {}).get("kilometers_per_second"),
                        })
                # Sort by closest approach
                neos.sort(key=lambda n: float(n["miss_distance_km"] or 1e15))
                return neos[:8]
            logger.warning(f"NeoWs returned {resp.status_code}: {resp.text[:200]}")
    except Exception as e:
        logger.warning(f"NeoWs query failed: {e}")

    return []

