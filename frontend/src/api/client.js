/**
 * PhotonX API client
 * ==================
 * Talks to the FastAPI backend under /api. When the site is statically hosted
 * (GitHub Pages) or the backend is unreachable, the same calls are answered by
 * in-browser models from ./offline.js.
 *
 * Every response object gets a `_source` field: 'live' when the backend
 * answered, 'model' when an offline model did. The UI uses it to label data.
 */

import { resolveCelestialTarget } from '../data/celestialCatalog.js';
import { getOfflineResponse } from './offline.js';

const API_BASE = (import.meta.env.VITE_API_BASE || '/api').replace(/\/$/, '');
const REQUEST_TIMEOUT_MS = 6000;
const BACKEND_RETRY_MS = 30000;

function detectStaticHosting() {
  if (import.meta.env.VITE_STATIC_MODE === 'true') return true;
  if (import.meta.env.VITE_STATIC_MODE === 'false') return false;
  if (typeof window === 'undefined') return true;
  const { hostname, protocol, port } = window.location;
  if (protocol === 'file:') return true;
  if (/github\.io$|vercel\.app$|netlify\.app$|pages\.dev$/.test(hostname)) return true;
  // `vite preview` (4173) serves only static files; the dev server proxies /api.
  if ((hostname === 'localhost' || hostname === '127.0.0.1') && port === '4173') return true;
  return false;
}

const staticHosting = detectStaticHosting();
let backendDownUntil = 0;
const listeners = new Set();
let currentMode = staticHosting ? 'model' : 'unknown';

function setMode(mode) {
  if (mode === currentMode) return;
  currentMode = mode;
  listeners.forEach((fn) => fn(mode));
}

/** 'live' | 'model' | 'unknown' */
export function getDataMode() {
  return currentMode;
}

export function subscribeDataMode(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function tag(result, source) {
  if (result && typeof result === 'object' && !Array.isArray(result)) {
    return { ...result, _source: source };
  }
  return result;
}

function offline(endpoint, params) {
  return tag(getOfflineResponse(endpoint, params), 'model');
}

async function request(endpoint, params = {}) {
  // Spectra of recognised catalog objects come from the curated physical
  // models even when the backend is up: they encode the object's real type.
  if (endpoint === '/spectra' && params.target && resolveCelestialTarget(params.target)) {
    return offline(endpoint, params);
  }

  if (staticHosting || Date.now() < backendDownUntil) {
    return offline(endpoint, params);
  }

  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, val]) => {
    if (val !== undefined && val !== null && val !== '') query.set(key, String(val));
  });
  const url = `${API_BASE}${endpoint}${query.toString() ? `?${query}` : ''}`;

  let res;
  try {
    res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(REQUEST_TIMEOUT_MS) : undefined,
    });
  } catch {
    // Network error or timeout: the backend is not there. Stop asking for a while.
    backendDownUntil = Date.now() + BACKEND_RETRY_MS;
    setMode('model');
    return offline(endpoint, params);
  }

  const isJson = (res.headers.get('content-type') || '').includes('application/json');

  if (res.ok && isJson) {
    setMode('live');
    return tag(await res.json(), 'live');
  }

  // A 4xx from a running backend is a real answer (e.g. "name not found").
  if (res.status >= 400 && res.status < 500 && isJson) {
    setMode('live');
    const body = await res.json().catch(() => ({}));
    if (endpoint === '/resolve') {
      // Let the offline catalog try before giving up on a name.
      try {
        return offline(endpoint, params);
      } catch {
        /* fall through to the backend's message */
      }
    }
    throw new Error(body.detail || body.error || `Request failed (${res.status})`);
  }

  // 5xx, HTML from a dev proxy with no backend, and so on.
  if (!isJson || res.status === 502 || res.status === 503 || res.status === 504) {
    backendDownUntil = Date.now() + BACKEND_RETRY_MS;
    setMode('model');
  }
  return offline(endpoint, params);
}

export const api = {
  health: () => request('/health'),
  sky: (ra, dec, radiusArcsec = 60, collection = 'spherex') =>
    request('/sky', { ra, dec, radius_arcsec: radiusArcsec, collection }),
  cutout: (ra, dec, channel = 42, sizeArcsec = 120, imageUrl = '') =>
    request('/cutout', { ra, dec, channel, size_arcsec: sizeArcsec, image_url: imageUrl }),
  spectra: (ra, dec, epoch = '2025-W18', target = '') => request('/spectra', { ra, dec, epoch, target }),
  diff: (ra, dec, epochA = '2025-W18', epochB = '2025-W44', channel = 42, threshold = 3.0) =>
    request('/diff', { ra, dec, epoch_a: epochA, epoch_b: epochB, channel, threshold }),
  objects: (ra, dec, epochA = '2025-W18', epochB = '2025-W44') =>
    request('/objects', { ra, dec, epoch_a: epochA, epoch_b: epochB }),
  resolve: (name) => request('/resolve', { name }),
  enrich: (ra, dec, radiusArcsec = 30) => request('/enrich', { ra, dec, radius_arcsec: radiusArcsec }),
  observability: (ra, dec, lat = 0, lon = 0) => request('/observability', { ra, dec, lat, lon }),
  featured: () => request('/featured'),
  skyview: (ra, dec, survey = 'dss', pixels = 400, sizeDeg = 0.5) =>
    request('/skyview', { ra, dec, survey, pixels, size_deg: sizeDeg }),
  apod: (date = null, count = 1) => request('/apod', { ...(date ? { date } : {}), count }),
  neo: () => request('/neo'),
  spaceWeather: () => request('/space-weather'),
  epic: (date = null) => request('/epic', { ...(date ? { date } : {}) }),
};

export {
  resolveCelestialTarget,
  ALL_CONSTELLATIONS,
  MASTER_CELESTIAL_TARGETS,
  getSearchSuggestions,
} from '../data/celestialCatalog.js';
