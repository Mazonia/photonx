# PhotonX

**Browse the sky in SPHEREx's 102 infrared colours, compare survey passes to find things that move, and read 0.75–5 µm spectra in the browser.**

NASA Space Apps Challenge 2026 · Challenge: *Planet X and SPHEREx* · by Mazonia

[![Live app](https://img.shields.io/badge/Live%20app-mazonia.github.io%2Fphotonx-0D9488?style=for-the-badge)](https://mazonia.github.io/photonx/)
[![Slides](https://img.shields.io/badge/Slides-7--slide%20deck-4A7C3B?style=for-the-badge)](https://mazonia.github.io/photonx/presentation.html)
[![CI](https://github.com/Mazonia/photonx/actions/workflows/ci.yml/badge.svg)](https://github.com/Mazonia/photonx/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=for-the-badge)](LICENSE)

![PhotonX tracking Barnard's Star](frontend/public/docs/screenshots/photonx.png)

## Why

SPHEREx maps the whole sky in 102 near-infrared channels every six months. The data arrive as large multi-extension FITS files that need DS9 or custom Python to explore. PhotonX puts that workflow in a web page: pick a target, flip between epochs the way Clyde Tombaugh found Pluto, subtract them to isolate movers, and check a source's spectrum for water, CO₂ and methane.

## What you can do

| | |
|---|---|
| **Explore the sky** | Pan, pinch and zoom from 95° down to 0.05°. Constellations, an equatorial grid, real survey imagery (DSS, 2MASS, WISE via NASA SkyView) and rendered planets. Every view has a shareable URL. |
| **Pick a channel** | All 102 SPHEREx channels, laid out exactly as the instrument samples them: six bands of 17 log-spaced channels each. Presets jump to diagnostic features (H₂O, CH₄, CO, CO₂ ice). |
| **Blink two epochs** | Press <kbd>Space</kbd> to alternate between passes. Stars stay put; Barnard's Star, Proxima Centauri and WISE 0855−0714 jump (shown ×12 so the motion is visible, with the true shift labelled). |
| **Find movers** | Epoch differencing with an adjustable σ threshold. Moving sources leave a dipole (dark where they were, bright where they went); each candidate gets a shift, position angle and classification. |
| **Read a spectrum** | 102-point spectrum on a log wavelength axis with detector bands shaded, feature markers, epoch comparison, data table and CSV export. |
| **Cross-match** | SIMBAD identification, confirmed exoplanets (NASA Exoplanet Archive) and near-Earth asteroids for the field. |
| **Plan an observation** | Altitude, airmass, Sun and Moon for your location, plus live weather when the backend can reach a provider. |
| **Hunt** | Flag candidates with a classification, confidence and measured shift; the log is saved in the browser and exports to Markdown or CSV. |
| **NASA open data** | Astronomy Picture of the Day, this week's asteroid close approaches (NeoWs) and space weather (DONKI). |

| Spectrum | Movers |
|---|---|
| ![Spectrum tab](frontend/public/docs/screenshots/spectrum_tab.png) | ![Movers tab](frontend/public/docs/screenshots/diff_tab_active.png) |
| **Hunt mode** | **Constellations at 35°** |
| ![Hunt mode](frontend/public/docs/screenshots/hunt_mode_active.png) | ![Orion](frontend/public/docs/screenshots/constellations_orion.png) |

It also works on phones (bottom navigation switches between sky, data and hunt) and has a light theme.

## Live data vs. models: what is real

PhotonX runs in two modes, and the header pill always says which one you're in.

- **Live API** (backend running): name resolution, SIMBAD, the Exoplanet Archive, SkyView imagery, NASA APOD/NeoWs/DONKI and weather come from the real services.
- **Offline models** (e.g. the GitHub Pages demo, or when the backend is unreachable): the same endpoints are answered in the browser by documented models. Responses are tagged, and panels show a *Model* or *Sample* badge.

Some parts are modelled in both modes, and the app labels them as such:

- **SPHEREx image tiles, spectra and difference images are synthetic.** They use the real channel grid, blackbody colours, a wavelength-dependent PSF and catalogue proper motions, but they are not yet read from IRSA FITS files. Spectra for recognised targets (Barnard's Star, TRAPPIST-1, WISE 0855, Mars, the Orion Nebula and others) come from physical templates; other positions get a seeded synthetic source.
- Field "movers" other than the known benchmarks are injected test sources, there to exercise the detector.

The backend's detection code is real: it estimates noise from the median absolute deviation, finds 4-connected blobs, pairs positive and negative lobes into dipoles, and fits a dipole model to measure sub-pixel shifts. On the synthetic frames it recovers Barnard's Star's 5.2″ six-month shift to within 1%, and its position angle to within 1°. Reading real SPHEREx frames is the next step (`backend/services/fits_processor.py` already fetches and parses IRSA cutouts when given an image URL).

## Keyboard shortcuts

| Key | Action | Key | Action |
|---|---|---|---|
| <kbd>Space</kbd> | Blink epochs A/B | <kbd>/</kbd> | Search |
| <kbd>+</kbd> <kbd>−</kbd> | Zoom | <kbd>←</kbd> <kbd>↑</kbd> <kbd>→</kbd> <kbd>↓</kbd> | Pan (east is left) |
| <kbd>[</kbd> <kbd>]</kbd> | Previous / next channel preset | <kbd>G</kbd> <kbd>C</kbd> <kbd>M</kbd> | Grid, constellations, movers overlay |
| <kbd>F</kbd> | Show / hide the data panel | <kbd>T</kbd> | Light / dark theme |
| <kbd>P</kbd> | Open the slides | <kbd>?</kbd> | All shortcuts |
| <kbd>Esc</kbd> | Close dialogs | | |

## Run it locally

**Frontend only** (offline models, no keys needed):

```bash
cd frontend
npm ci
npm run dev            # http://localhost:5173
```

**With the backend** (live data):

```bash
cd backend
python -m venv .venv && . .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                              # optional: add your own keys
uvicorn main:app --reload --port 8000             # API docs at http://localhost:8000/docs
```

Then start the frontend as above; Vite proxies `/api` to port 8000. On Windows, `start_dev.bat` starts both.

**Docker:** `docker compose up --build`, then open http://localhost:5173.

### Configuration (`backend/.env`)

| Variable | Default | Purpose |
|---|---|---|
| `NASA_API_KEY` | `DEMO_KEY` | api.nasa.gov key for APOD, NeoWs and DONKI. `DEMO_KEY` works but is rate-limited; get a free key at https://api.nasa.gov. |
| `OPENWEATHER_API_KEY` | none | Optional; Open-Meteo is used without a key otherwise. |
| `METEOMATICS_USERNAME` / `_PASSWORD` | none | Optional weather provider. |
| `CORS_ORIGINS` | localhost dev ports and GitHub Pages | Comma-separated list of allowed origins. |
| `CACHE_TTL_SECONDS` | `3600` | Response cache lifetime. |

Frontend build variables: `VITE_API_BASE` (default `/api`) and `VITE_STATIC_MODE` (`true` forces offline models, `false` forces the backend).

## Tests

```bash
cd backend && pip install -r requirements-dev.txt && python -m pytest    # 35 tests, network blocked
cd frontend && npm test                                                  # 19 tests
```

The backend suite blocks all outbound HTTP, so it checks the fallbacks users get when IRSA, SIMBAD or NASA are down. It also checks that the frontend and backend agree on the SPHEREx channel table, that benchmark movers are recovered with the right shift and position angle, and that the cutout endpoint refuses non-IRSA URLs. CI runs both suites on every push; the Pages deploy runs the frontend tests before publishing.

## Project layout

```
backend/            FastAPI service
  services/         spherex (instrument grid), diff_engine, fits_processor, spectrum,
                    resolver, enrichment, observability, skyview, nasa_apis, irsa
  data/             featured targets (shared with the frontend's offline list)
  tests/            pytest suite
frontend/
  src/api/          client (live/offline switching) and offline models
  src/lib/          spherex grid, astronomy maths, URL state (+ unit tests)
  src/components/   sky canvas, detail panel tabs, hunt mode, dialogs
  public/           slides, .pptx and screenshots (deployed with the site)
docs/               submission text, speaker script, demo script
scripts/            capture_screenshots.py (Playwright), generate_pptx.py
```

## API

All endpoints are `GET` under `/api`: `health`, `featured`, `resolve`, `sky`, `cutout`, `spectra`, `diff`, `objects`, `enrich`, `observability`, `skyview`, `apod`, `neo`, `space-weather`, `epic`. Interactive documentation is at `/docs` when the backend is running.

## Data sources

| Resource | Provider | Used for |
|---|---|---|
| SPHEREx QR2 | NASA / Caltech / IPAC IRSA, [DOI 10.26131/IRSA629](https://doi.org/10.26131/IRSA629) | Survey metadata and image access (SIA2, TAP) |
| SkyView | NASA GSFC | DSS2, 2MASS and WISE imagery (WISE 3.4 µm stands in for SPHEREx imagery) |
| Exoplanet Archive | NASA / Caltech / IPAC | Confirmed planets near a position |
| SIMBAD | CDS Strasbourg | Name resolution and object identification |
| APOD, NeoWs, DONKI | api.nasa.gov | Picture of the day, asteroid approaches, space weather |
| Open-Meteo / OpenWeather / Meteomatics | various | Cloud cover and weather for observability |

## More

- Slides: [presentation.html](https://mazonia.github.io/photonx/presentation.html) · [PowerPoint](https://mazonia.github.io/photonx/PhotonX_Official_Presentation.pptx)
- [Submission text](docs/PROJECT_SUBMISSION.md) · [Speaker script](docs/SLIDES_SPEAKER_SCRIPT_LAYMAN.md) · [30-second demo script](docs/DEMO_VIDEO_SCRIPT_30S.md)

## License

MIT. Dataset citation: NASA/IPAC Infrared Science Archive (IRSA), SPHEREx Science Team, DOI 10.26131/IRSA629.
