"""
Test configuration.

Every outbound HTTP call is blocked, so the suite runs offline and exercises
the same fallbacks a user gets when IRSA, SIMBAD or NASA APIs are down.
"""

from __future__ import annotations

import sys
from pathlib import Path

import httpx
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


@pytest.fixture(autouse=True)
def no_network(monkeypatch):
    async def blocked(self, request, *args, **kwargs):
        raise httpx.ConnectError("network disabled in tests", request=request)

    monkeypatch.setattr(httpx.AsyncClient, "send", blocked)

    from cache import cutout_cache, resolve_cache, sky_cache

    for cache in (sky_cache, cutout_cache, resolve_cache):
        cache.clear()
    yield


@pytest.fixture()
def client():
    from fastapi.testclient import TestClient

    from main import app

    with TestClient(app) as c:
        yield c
