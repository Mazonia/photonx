"""
PhotonX Backend — Main FastAPI Application
=============================================
Interactive SPHEREx sky browser API for the
NASA Space Apps Challenge 2026.

Team: PhotonX (Mazonia) | Challenge: Planet X and SPHEREx
Data: NASA/IPAC IRSA SPHEREx QR2 (DOI: 10.26131/IRSA629)
"""

from __future__ import annotations

import json
import logging
import sys
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from config import APP_VERSION, settings
from cache import sky_cache, cutout_cache, resolve_cache
from services.irsa import query_spherex_images
from services.fits_processor import fetch_cutout_png
from services.spectrum import extract_spectrum
from services.diff_engine import compute_diff
from services.resolver import resolve_name
from services.enrichment import enrich_position
from services.observability import check_observability
from services.skyview import fetch_survey_image
from services.nasa_apis import get_apod, get_neo_stats, get_space_weather, get_epic_imagery

# ──────────────────────────────────────────────
# Logging
# ──────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(name)-24s  %(levelname)-5s  %(message)s",
    stream=sys.stdout,
)
logger = logging.getLogger("photonx")
# httpx logs full request URLs at INFO, and several upstream APIs take their key
# as a query parameter. Keep those keys out of the logs.
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)

# ──────────────────────────────────────────────
# App
# ──────────────────────────────────────────────
app = FastAPI(
    title="PhotonX API",
    description="Interactive SPHEREx infrared sky browser — NASA Space Apps 2026",
    version=APP_VERSION,
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,  # the API is public and uses no cookies
    allow_methods=["GET"],
    allow_headers=["*"],
)

# ──────────────────────────────────────────────
# Featured Targets (shared with the frontend's offline list)
# ──────────────────────────────────────────────
FEATURED_TARGETS = json.loads((Path(__file__).resolve().parent / "data" / "featured_targets.json").read_text(encoding="utf-8"))


# ──────────────────────────────────────────────
# Error handler
# ──────────────────────────────────────────────
@app.exception_handler(HTTPException)
async def http_exception_handler(request, exc):
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": exc.detail, "detail": str(exc.detail), "status_code": exc.status_code},
    )


@app.exception_handler(Exception)
async def generic_exception_handler(request, exc):
    logger.exception("Unhandled error")
    return JSONResponse(
        status_code=500,
        content={"error": "Internal server error", "detail": "Unexpected server error.", "status_code": 500},
    )


# ──────────────────────────────────────────────
# Routes
# ──────────────────────────────────────────────
@app.get("/api/health")
async def health_check():
    """Health check endpoint."""
    return {
        "status": "ok",
        "service": "photonx-backend",
        "version": APP_VERSION,
        "cache_size": sky_cache.size + cutout_cache.size + resolve_cache.size,
    }


@app.get("/api/sky")
async def get_sky_images(
    ra: float = Query(..., ge=0, le=360, description="Right Ascension in degrees"),
    dec: float = Query(..., ge=-90, le=90, description="Declination in degrees"),
    radius_arcsec: float = Query(60.0, ge=1, le=600, description="Search radius in arcseconds"),
    collection: str = Query("spherex", description="IRSA collection name"),
):
    """Query IRSA for SPHEREx images covering a sky position."""
    try:
        result = await query_spherex_images(ra, dec, radius_arcsec, collection)
        return result
    except Exception as e:
        logger.error(f"/api/sky failed: {e}")
        raise HTTPException(status_code=502, detail="IRSA query failed. The upstream service may be unavailable.")


@app.get("/api/cutout")
async def get_cutout(
    ra: float = Query(..., ge=0, le=360),
    dec: float = Query(..., ge=-90, le=90),
    size_arcsec: float = Query(120.0, ge=10, le=600),
    channel: int = Query(48, ge=0, le=101, description="SPHEREx spectral channel (0-101)"),
    image_url: str = Query("", description="IRSA image access URL"),
):
    """Fetch a FITS cutout and return as PNG image."""
    try:
        result = await fetch_cutout_png(image_url, ra, dec, size_arcsec, channel)
        return result
    except Exception as e:
        logger.error(f"/api/cutout failed: {e}")
        raise HTTPException(status_code=502, detail="Cutout fetch failed. The upstream service may be unavailable.")


@app.get("/api/spectra")
async def get_spectrum(
    ra: float = Query(..., ge=0, le=360),
    dec: float = Query(..., ge=-90, le=90),
    epoch: str = Query("2025-W18", description="Observation epoch"),
    target: str = Query("", max_length=120, description="Optional target name, echoed back"),
):
    """Extract the full 102-band spectrum for a sky position."""
    try:
        result = await extract_spectrum(ra, dec, epoch, target)
        return result
    except Exception as e:
        logger.error(f"/api/spectra failed: {e}")
        raise HTTPException(status_code=502, detail="Spectrum extraction failed. The upstream service may be unavailable.")


@app.get("/api/diff")
async def get_diff(
    ra: float = Query(..., ge=0, le=360),
    dec: float = Query(..., ge=-90, le=90),
    epoch_a: str = Query("2025-W18"),
    epoch_b: str = Query("2025-W44"),
    channel: int = Query(48, ge=0, le=101),
    threshold: float = Query(3.0, ge=1.0, le=10.0),
):
    """Compute epoch difference and detect moving objects."""
    try:
        result = await compute_diff(ra, dec, epoch_a, epoch_b, channel, threshold)
        return result
    except Exception as e:
        logger.error(f"/api/diff failed: {e}")
        raise HTTPException(status_code=502, detail="Diff computation failed. The upstream service may be unavailable.")


@app.get("/api/objects")
async def get_objects(
    ra: float = Query(..., ge=0, le=360),
    dec: float = Query(..., ge=-90, le=90),
    epoch_a: str = Query("2025-W18"),
    epoch_b: str = Query("2025-W44"),
    threshold: float = Query(3.0, ge=1.0, le=10.0),
):
    """Detect candidate moving objects between two epochs."""
    try:
        diff_result = await compute_diff(ra, dec, epoch_a, epoch_b, 48, threshold)
        return {
            "position": {"ra": ra, "dec": dec},
            "epoch_a": epoch_a,
            "epoch_b": epoch_b,
            "candidates": diff_result["candidates"],
            "total_candidates": len(diff_result["candidates"]),
        }
    except Exception as e:
        logger.error(f"/api/objects failed: {e}")
        raise HTTPException(status_code=502, detail="Object detection failed. The upstream service may be unavailable.")


@app.get("/api/resolve")
async def resolve(
    name: str = Query(..., min_length=1, description="Object name or coordinates"),
):
    """Resolve an astronomical object name to sky coordinates."""
    try:
        result = await resolve_name(name)
        return result
    except ValueError as e:
        raise HTTPException(status_code=404, detail=str(e))
    except Exception as e:
        logger.error(f"/api/resolve failed: {e}")
        raise HTTPException(status_code=502, detail="Name resolution failed. The upstream service may be unavailable.")


@app.get("/api/enrich")
async def enrich(
    ra: float = Query(..., ge=0, le=360),
    dec: float = Query(..., ge=-90, le=90),
    radius_arcsec: float = Query(30.0, ge=1, le=300),
):
    """Get cross-reference enrichment data for a sky position."""
    try:
        result = await enrich_position(ra, dec, radius_arcsec)
        return result
    except Exception as e:
        logger.error(f"/api/enrich failed: {e}")
        raise HTTPException(status_code=502, detail="Enrichment failed. The upstream service may be unavailable.")


@app.get("/api/observability")
async def observability(
    ra: float = Query(..., ge=0, le=360),
    dec: float = Query(..., ge=-90, le=90),
    lat: float = Query(0.0, ge=-90, le=90, description="Observer latitude"),
    lon: float = Query(0.0, ge=-180, le=180, description="Observer longitude"),
):
    """Check if a sky position is observable tonight from a location."""
    try:
        result = await check_observability(ra, dec, lat, lon)
        return result
    except Exception as e:
        logger.error(f"/api/observability failed: {e}")
        raise HTTPException(status_code=502, detail="Observability check failed. The upstream service may be unavailable.")


@app.get("/api/featured")
async def featured_targets():
    """Get a curated list of interesting sky targets to explore."""
    return {
        "targets": FEATURED_TARGETS,
        "total": len(FEATURED_TARGETS),
    }


@app.get("/api/skyview")
async def skyview_cutout(
    ra: float = Query(..., ge=0, le=360),
    dec: float = Query(..., ge=-90, le=90),
    survey: str = Query("dss", description="Survey: dss, 2mass, wise, spherex"),
    pixels: int = Query(400, ge=100, le=800),
    size_deg: float = Query(0.5, ge=0.01, le=5.0),
):
    """Fetch authentic all-sky survey imagery from NASA Goddard SkyView."""
    try:
        result = await fetch_survey_image(ra, dec, survey, pixels, size_deg)
        return result
    except Exception as e:
        logger.error(f"/api/skyview failed: {e}")
        raise HTTPException(status_code=502, detail="SkyView query failed. The upstream service may be unavailable.")


@app.get("/api/apod")
async def astronomy_picture_of_day(
    date: str = Query(None, description="Date YYYY-MM-DD (None = today)"),
    count: int = Query(1, ge=1, le=10, description="Number of random APODs"),
):
    """Fetch NASA Astronomy Picture of the Day."""
    try:
        result = await get_apod(date, count)
        return result
    except Exception as e:
        logger.error(f"/api/apod failed: {e}")
        raise HTTPException(status_code=502, detail="APOD fetch failed. The upstream service may be unavailable.")


@app.get("/api/neo")
async def near_earth_objects():
    """Fetch NEO (Near-Earth Object) feed for the past 7 days from NASA NeoWs."""
    try:
        result = await get_neo_stats()
        return result
    except Exception as e:
        logger.error(f"/api/neo failed: {e}")
        raise HTTPException(status_code=502, detail="NEO fetch failed. The upstream service may be unavailable.")


@app.get("/api/space-weather")
async def space_weather():
    """Fetch recent space weather events (CMEs, geomagnetic storms) from NASA DONKI."""
    try:
        result = await get_space_weather()
        return result
    except Exception as e:
        logger.error(f"/api/space-weather failed: {e}")
        raise HTTPException(status_code=502, detail="Space weather fetch failed. The upstream service may be unavailable.")


@app.get("/api/epic")
async def epic_earth_imagery(
    date: str = Query(None, description="Date YYYY-MM-DD for EPIC imagery"),
):
    """Fetch NASA EPIC Earth polychromatic imagery."""
    try:
        result = await get_epic_imagery(date)
        return result
    except Exception as e:
        logger.error(f"/api/epic failed: {e}")
        raise HTTPException(status_code=502, detail="EPIC imagery fetch failed. The upstream service may be unavailable.")


# ──────────────────────────────────────────────
# Startup
# ──────────────────────────────────────────────
if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host=settings.host, port=settings.port, reload=settings.debug)

