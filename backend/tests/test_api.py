"""End-to-end checks of every endpoint with the network disabled."""

import base64


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["version"] == "2.0.0"


def test_featured(client):
    targets = client.get("/api/featured").json()["targets"]
    assert any(t["name"] == "Barnard's Star" for t in targets)


def test_resolve_known_and_coordinates(client):
    barnard = client.get("/api/resolve", params={"name": "Barnard's Star"}).json()
    assert abs(barnard["ra"] - 269.4521) < 0.1
    coords = client.get("/api/resolve", params={"name": "83.82 -5.39"}).json()
    assert abs(coords["ra"] - 83.82) < 1e-6 and abs(coords["dec"] + 5.39) < 1e-6


def test_resolve_unknown_is_404_without_network(client):
    r = client.get("/api/resolve", params={"name": "definitely not a star xyz"})
    assert r.status_code in (404, 502)
    assert "Traceback" not in r.text


def test_spectrum_shape(client):
    r = client.get("/api/spectra", params={"ra": 10.0, "dec": 20.0, "target": "test"})
    body = r.json()
    spectrum = body["spectrum"]
    assert len(spectrum) == 102
    wavelengths = [p["wavelength_um"] for p in spectrum]
    assert wavelengths == sorted(wavelengths)
    assert all(p["flux"] >= 0 and p["flux_err"] > 0 for p in spectrum)
    assert body["spectral_classification"].endswith("(synthetic)")
    assert body["target"] == "test"


def test_spectrum_is_stable_between_calls(client):
    a = client.get("/api/spectra", params={"ra": 10.0, "dec": 20.0}).json()["spectrum"]
    b = client.get("/api/spectra", params={"ra": 10.0, "dec": 20.0}).json()["spectrum"]
    assert a == b


def test_cutout_is_png(client):
    body = client.get("/api/cutout", params={"ra": 10.0, "dec": 20.0, "channel": 48}).json()
    png = base64.b64decode(body["image_base64"])
    assert png.startswith(b"\x89PNG")
    assert body["band"]["band"] == 3
    assert body["demo_mode"] is True


def test_cutout_refuses_non_irsa_urls(client, monkeypatch):
    from services import fits_processor

    assert not fits_processor._is_allowed_image_url("http://169.254.169.254/latest/meta-data")
    assert not fits_processor._is_allowed_image_url("https://example.com/x.fits")
    assert not fits_processor._is_allowed_image_url("http://irsa.ipac.caltech.edu/x.fits")
    assert fits_processor._is_allowed_image_url("https://irsa.ipac.caltech.edu/ibe/data/x.fits")
    r = client.get("/api/cutout", params={"ra": 1, "dec": 1, "image_url": "http://127.0.0.1:22/"})
    assert r.status_code == 200 and r.json()["demo_mode"] is True


def test_diff_endpoint(client):
    body = client.get(
        "/api/diff", params={"ra": 269.4521, "dec": 4.6933, "epoch_a": "2025-W18", "epoch_b": "2025-W44"}
    ).json()
    assert body["baseline_months"] == 6
    names = [c["name"] for c in body["candidates"]]
    assert "Barnard's Star" in names
    assert base64.b64decode(body["diff_image_base64"]).startswith(b"\x89PNG")


def test_objects_endpoint(client):
    body = client.get("/api/objects", params={"ra": 269.4521, "dec": 4.6933}).json()
    assert body["total_candidates"] == len(body["candidates"]) > 0


def test_enrich_benchmark_has_corrected_planet(client):
    body = client.get("/api/enrich", params={"ra": 269.4521, "dec": 4.6933}).json()
    planet = body["exoplanets"][0]
    assert planet["name"] == "Barnard's Star b"
    assert planet["orbital_period_days"] < 4  # the 2024 detection, not the refuted 233-day claim
    assert body["neos_are_sample"] is True


def test_observability_without_weather(client):
    body = client.get("/api/observability", params={"ra": 83.8, "dec": -5.4, "lat": 5.6, "lon": -0.2}).json()
    assert body["cloud_cover_pct"] is None  # no invented weather
    assert body["sky_state"] in {"day", "civil twilight", "nautical twilight", "astronomical twilight", "night"}
    assert -90 <= body["sun_altitude_deg"] <= 90
    assert body["is_night"] == (body["sun_altitude_deg"] < -12)


def test_nasa_feeds_fall_back_to_labelled_samples(client):
    assert client.get("/api/neo").json()["sample"] is True
    weather = client.get("/api/space-weather").json()
    assert weather["sample"] is True and weather["cmes"] == []
    assert client.get("/api/epic").json()["sample"] is True
    assert client.get("/api/apod").json()["apods"]


def test_validation_errors(client):
    assert client.get("/api/spectra", params={"ra": 400, "dec": 0}).status_code == 422
    assert client.get("/api/diff", params={"ra": 0, "dec": 0, "channel": 150}).status_code == 422
