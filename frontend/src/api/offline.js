/**
 * PhotonX offline models
 * ======================
 * In-browser stand-ins for every backend endpoint. They are used when the
 * site runs on static hosting (GitHub Pages) or the FastAPI backend is not
 * reachable. Every response carries `_source: 'model'` so the interface can
 * say plainly that it is showing modelled, not archival, data.
 */

import {
  resolveCelestialTarget,
  MASTER_CELESTIAL_TARGETS,
} from '../data/celestialCatalog.js';
import { getAuthenticSpectrophotometricProfile } from '../data/spectralModels.js';
import { channelToWavelength, clampChannel, DEFAULT_CHANNEL } from '../lib/spherex.js';
import {
  airmass as airmassOf,
  altitudeOf,
  angularSeparation,
  moonPhase,
  skyState,
  sunAltitude,
} from '../lib/astro.js';

export const EPOCHS = ['2025-W18', '2025-W44', '2026-W18', '2026-W44'];
const SPHEREX_PIXEL_ARCSEC = 6.15;

/** Months between two "YYYY-Www" epochs (signed). */
export function epochDeltaMonths(epochA, epochB) {
  const toWeeks = (e) => {
    const m = /^(\d{4})-W(\d{1,2})$/.exec(e || '');
    return m ? Number(m[1]) * 52.1775 + Number(m[2]) : NaN;
  };
  const d = toWeeks(epochB) - toWeeks(epochA);
  return Number.isFinite(d) ? Math.round((d / 4.348) * 10) / 10 : 0;
}

export const CURATED_TARGETS = [
  {
    name: 'Proxima Centauri',
    ra: 217.4289,
    dec: -62.6795,
    description: 'Nearest star to the Sun (4.25 light-years) and host of the habitable-zone planet Proxima b.',
    category: 'Nearest Star',
    why_interesting: 'High proper motion (3.85″/yr) and frequent flares make it a natural multi-epoch target.',
  },
  {
    name: "Barnard's Star",
    ra: 269.4521,
    dec: 4.6933,
    description: 'Single star with the largest known proper motion (10.3″/yr), 5.96 light-years away.',
    category: 'High Proper Motion',
    why_interesting: 'Moves about 5″ between six-month SPHEREx passes: the reference test for mover detection.',
  },
  {
    name: 'WISE 0855-0714',
    ra: 133.7933,
    dec: -7.2451,
    description: 'The coldest known brown dwarf (about 285 K), 7.4 light-years away and invisible in optical light.',
    category: 'Brown Dwarf',
    why_interesting: 'A cold, faint, fast-moving Planet X analogue whose methane and water features fall in SPHEREx bands.',
  },
  {
    name: 'COSMOS Deep Field',
    ra: 150.1192,
    dec: 2.2058,
    description: 'The best-studied extragalactic survey field, dense with galaxies.',
    category: 'Deep Field',
    why_interesting: 'A benchmark for fitting galaxy spectral energy distributions and photometric redshifts.',
  },
  {
    name: 'Andromeda Galaxy (M31)',
    ra: 10.6847,
    dec: 41.2687,
    description: 'Nearest large spiral galaxy, 2.5 million light-years away.',
    category: 'Galaxy',
    why_interesting: 'Near-infrared light traces its old stellar population through the dust lanes.',
  },
  {
    name: 'Orion Nebula (M42)',
    ra: 83.8221,
    dec: -5.3911,
    description: 'Nearest massive star-forming region, bright in PAH and ice features.',
    category: 'Nebula',
    why_interesting: 'Mapping H₂O, CO₂ and CO ices in stellar nurseries is a core SPHEREx science goal.',
  },
  {
    name: 'Epsilon Indi B',
    ra: 330.8413,
    dec: -56.786,
    description: 'Binary brown dwarf 12 light-years away, bound to the star Epsilon Indi A.',
    category: 'Brown Dwarf',
    why_interesting: 'Two cold sources sharing a large proper motion.',
  },
  {
    name: 'TRAPPIST-1',
    ra: 346.6223,
    dec: -5.0413,
    description: 'Ultra-cool dwarf with seven Earth-sized planets, three in the habitable zone.',
    category: 'Exoplanet Host',
    why_interesting: 'Its near-infrared spectrum constrains stellar activity that affects planet atmospheres.',
  },
  {
    name: 'Galactic Center (Sgr A*)',
    ra: 266.4168,
    dec: -29.0078,
    description: 'The supermassive black hole at the core of the Milky Way.',
    category: 'Black Hole',
    why_interesting: 'Dust extinction falls roughly tenfold between optical light and the 2 to 5 µm SPHEREx bands.',
  },
  {
    name: 'Pleiades (M45)',
    ra: 56.6011,
    dec: 24.1141,
    description: 'Young open cluster 444 light-years away with blue reflection nebulosity.',
    category: 'Star Cluster',
    why_interesting: 'Bright, well-measured stars make it a good field for checking the point-spread function.',
  },
  {
    name: 'Eta Carinae',
    ra: 161.2647,
    dec: -59.6844,
    description: 'Luminous blue variable binary surrounded by the Homunculus nebula.',
    category: 'Massive Star',
    why_interesting: 'Strong infrared variability from hot circumstellar dust.',
  },
];

/**
 * Confirmed planets for hosts in the catalog. Values from the NASA Exoplanet
 * Archive (Agol et al. 2021 for TRAPPIST-1; González Hernández et al. 2024
 * for Barnard b; Faria et al. 2022 for Proxima d). The 2018 Barnard's Star b
 * claim (232.8 d) was later refuted and is deliberately not listed.
 */
const EXOPLANET_HOSTS = [
  {
    host: 'Proxima Centauri', ra: 217.4289, dec: -62.6795, spectral_type: 'M5.5Ve', distance_pc: 1.301, mag_v: 11.13,
    planets: [
      { name: 'Proxima Centauri b', orbital_period_days: 11.186, mass_earth: 1.07, discovery_year: 2016 },
      { name: 'Proxima Centauri d', orbital_period_days: 5.122, mass_earth: 0.26, discovery_year: 2022 },
    ],
  },
  {
    host: "Barnard's Star", ra: 269.4521, dec: 4.6933, spectral_type: 'M4.0V', distance_pc: 1.828, mag_v: 9.51,
    planets: [{ name: "Barnard's Star b", orbital_period_days: 3.154, mass_earth: 0.37, discovery_year: 2024 }],
  },
  {
    host: 'TRAPPIST-1', ra: 346.6223, dec: -5.0413, spectral_type: 'M8.0V', distance_pc: 12.47, mag_v: 18.8,
    planets: [
      ['b', 1.511, 1.116, 1.374], ['c', 2.422, 1.097, 1.308], ['d', 4.049, 0.788, 0.388],
      ['e', 6.101, 0.92, 0.692], ['f', 9.208, 1.045, 1.039], ['g', 12.352, 1.129, 1.321], ['h', 18.773, 0.755, 0.326],
    ].map(([l, p, r, m]) => ({ name: `TRAPPIST-1 ${l}`, orbital_period_days: p, radius_earth: r, mass_earth: m, discovery_year: ['b', 'c', 'd'].includes(l) ? 2016 : 2017 })),
  },
  {
    host: '51 Pegasi', ra: 344.3666, dec: 20.7688, spectral_type: 'G2IV', distance_pc: 15.47, mag_v: 5.46,
    planets: [{ name: '51 Pegasi b', orbital_period_days: 4.231, mass_earth: 146, discovery_year: 1995 }],
  },
  {
    host: 'Kepler-186', ra: 298.6526, dec: 43.955, spectral_type: 'M1V', distance_pc: 177.6, mag_v: 15.29,
    planets: [{ name: 'Kepler-186 f', orbital_period_days: 129.94, radius_earth: 1.17, discovery_year: 2014 }],
  },
  {
    host: 'TOI-700', ra: 97.0961, dec: -65.5787, spectral_type: 'M2V', distance_pc: 31.13, mag_v: 13.1,
    planets: [{ name: 'TOI-700 d', orbital_period_days: 37.42, radius_earth: 1.07, discovery_year: 2020 }],
  },
];

/** Real near-Earth asteroids; approach figures are illustrative samples. */
const SAMPLE_NEOS = [
  {
    id: '2099942', name: '99942 Apophis', nasa_jpl_url: 'https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=99942',
    absolute_magnitude: 19.09, diameter_km_min: 0.31, diameter_km_max: 0.37, is_hazardous: true,
    close_approach_date: '2029-04-13', miss_distance_km: 38000, miss_distance_lunar: 0.1, velocity_km_s: 7.4, orbiting_body: 'Earth',
  },
  {
    id: '2101955', name: '101955 Bennu', nasa_jpl_url: 'https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=101955',
    absolute_magnitude: 20.21, diameter_km_min: 0.48, diameter_km_max: 0.51, is_hazardous: true,
    close_approach_date: '2135-09-25', miss_distance_km: 300000, miss_distance_lunar: 0.78, velocity_km_s: 6.0, orbiting_body: 'Earth',
  },
  {
    id: '2000433', name: '433 Eros', nasa_jpl_url: 'https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=433',
    absolute_magnitude: 10.38, diameter_km_min: 16.8, diameter_km_max: 16.8, is_hazardous: false,
    close_approach_date: '2056-01-24', miss_distance_km: 22600000, miss_distance_lunar: 58.8, velocity_km_s: 5.9, orbiting_body: 'Earth',
  },
];

const num = (v, fallback) => {
  const n = Number.parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
};

export function getOfflineResponse(endpoint, params = {}) {
  const ra = num(params.ra, 269.4521);
  const dec = num(params.dec, 4.6933);

  switch (endpoint) {
    case '/health':
      return { status: 'ok', service: 'photonx-web-observatory', version: __APP_VERSION__, mode: 'offline-models' };

    case '/featured':
      return { targets: CURATED_TARGETS, total: CURATED_TARGETS.length };

    case '/resolve':
      return resolveOffline(params.name);

    case '/sky':
      return {
        position: { ra, dec },
        radius_arcsec: num(params.radius_arcsec, 60),
        total_images: EPOCHS.length,
        epochs: EPOCHS,
        images: EPOCHS.map((epoch) => ({ epoch, ra, dec, band_count: 102, instrument: 'SPHEREx' })),
      };

    case '/spectra':
      return getAuthenticSpectrophotometricProfile(ra, dec, params.epoch || EPOCHS[0], params.target || '');

    case '/cutout': {
      const channel = clampChannel(params.channel ?? DEFAULT_CHANNEL);
      return {
        position: { ra, dec },
        epoch: params.epoch || EPOCHS[0],
        channel,
        wavelength_um: channelToWavelength(channel),
        width: 160,
        height: 120,
        image_base64: generateCutoutBase64(ra, dec, channel),
      };
    }

    case '/diff':
      return diffOffline(ra, dec, params);

    case '/enrich':
      return enrichOffline(ra, dec);

    case '/observability':
      return observabilityOffline(ra, dec, num(params.lat, 28.57), num(params.lon, -80.65));

    case '/apod':
      return {
        apods: [
          {
            title: 'SPHEREx: Seeing the Universe in 102 Colors',
            explanation:
              "NASA's SPHEREx space telescope surveys the entire sky in 102 near-infrared colors between 0.75 and 5.0 µm. Its spectra map water and other ices in molecular clouds, measure the 3D distribution of galaxies, and reveal faint, cold bodies that are invisible in optical light.",
            url: 'https://photojournal.jpl.nasa.gov/jpeg/PIA26420.jpg',
            hdurl: 'https://photojournal.jpl.nasa.gov/jpeg/PIA26420.jpg',
            media_type: 'image',
            date: new Date().toISOString().slice(0, 10),
            copyright: 'NASA / JPL-Caltech',
          },
        ],
        count: 1,
      };

    case '/neo':
      return {
        period: { start: '', end: '' },
        element_count: SAMPLE_NEOS.length,
        hazardous_count: SAMPLE_NEOS.filter((n) => n.is_hazardous).length,
        neos: SAMPLE_NEOS,
        sample: true,
      };

    case '/space-weather':
      return { period: { start: '', end: '' }, cmes: [], geomagnetic_storms: [], sample: true };

    case '/epic':
      return { images: [], count: 0, sample: true };

    case '/skyview':
      return {
        position: { ra, dec },
        survey: params.survey || 'dss',
        image_base64: generateCutoutBase64(ra, dec, DEFAULT_CHANNEL),
        provenance: 'Offline procedural model (SkyView unavailable without the backend)',
      };

    default:
      return {};
  }
}

function resolveOffline(rawName) {
  const name = (rawName || '').trim();
  if (!name) throw new Error('Enter an object name or sky coordinates.');

  const match = resolveCelestialTarget(name);
  if (match) {
    return {
      name: match.name,
      ra: match.ra,
      dec: match.dec,
      object_type: match.category || match.type || 'Celestial Object',
      description: match.desc || '',
    };
  }

  const lower = name.toLowerCase();
  const curated = CURATED_TARGETS.find(
    (t) => t.name.toLowerCase().includes(lower) || lower.includes(t.name.toLowerCase())
  );
  if (curated) {
    return { name: curated.name, ra: curated.ra, dec: curated.dec, object_type: curated.category, description: curated.description };
  }

  throw new Error(
    `No match for "${name}". Try a star (Sirius), constellation (Orion), planet (Jupiter) or coordinates such as 217.43, -62.68.`
  );
}

function enrichOffline(ra, dec) {
  // Nearest catalog object within half a degree stands in for a SIMBAD cone search.
  let nearest = null;
  let nearestSep = 0.5;
  MASTER_CELESTIAL_TARGETS.forEach((t) => {
    if (!Number.isFinite(t.ra) || !Number.isFinite(t.dec)) return;
    const sep = angularSeparation(ra, dec, t.ra, t.dec);
    if (sep < nearestSep) {
      nearest = t;
      nearestSep = sep;
    }
  });

  const host = EXOPLANET_HOSTS.find((h) => angularSeparation(ra, dec, h.ra, h.dec) < 0.1);

  return {
    position: { ra, dec },
    simbad_name: host?.host || nearest?.name || null,
    object_type: nearest?.category || (host ? 'Exoplanet host star' : null),
    spectral_type: host?.spectral_type || null,
    magnitude_v: host?.mag_v ?? (Number.isFinite(nearest?.mag) ? nearest.mag : null),
    distance_pc: host?.distance_pc ?? null,
    separation_arcsec: nearest ? Math.round(nearestSep * 3600) : null,
    exoplanets: host ? host.planets.map((p) => ({ host_star: host.host, ...p })) : [],
    nearby_neos: SAMPLE_NEOS,
    neos_are_sample: true,
  };
}

function observabilityOffline(ra, dec, lat, lon) {
  const now = new Date();
  const alt = altitudeOf(ra, dec, lat, lon, now);
  const sunAlt = sunAltitude(lat, lon, now);
  const state = skyState(sunAlt);
  const moon = moonPhase(now);
  const am = airmassOf(alt);
  const seeing = am ? Math.round((1.2 * Math.pow(am, 0.6) + 0.3) * 100) / 100 : null;
  const isNight = sunAlt < -12;
  const isObservable = isNight && alt > 10;

  let recommendation;
  if (!isNight) recommendation = `The Sun is at ${sunAlt.toFixed(0)}° (${state}). Wait until it is 12° below the horizon.`;
  else if (alt < 0) recommendation = `Target is ${Math.abs(alt).toFixed(1)}° below the horizon. Try again when it rises.`;
  else if (alt < 10) recommendation = `Target is only ${alt.toFixed(1)}° up. Expect heavy extinction; wait for it to climb.`;
  else if (moon.illumination > 80) recommendation = `Target at ${alt.toFixed(1)}° (airmass ${am}). Bright Moon will wash out faint sources.`;
  else recommendation = `Good window: target at ${alt.toFixed(1)}°, airmass ${am}, estimated seeing ${seeing}″.`;

  return {
    position: { ra, dec },
    observer_lat: lat,
    observer_lon: lon,
    provider: 'Offline ephemeris (weather unavailable)',
    weather: { temperature_c: null, humidity_pct: null, description: 'weather unavailable offline', wind_speed_ms: null },
    cloud_cover_pct: null,
    visibility_km: null,
    target_altitude_deg: Math.round(alt * 10) / 10,
    sun_altitude_deg: Math.round(sunAlt * 10) / 10,
    sky_state: state,
    airmass: am,
    seeing_arcsec: seeing,
    transparency_pct: null,
    moon_phase: moon.label,
    moon_illumination_pct: moon.illumination,
    is_night: isNight,
    is_observable: isObservable,
    recommendation,
  };
}

function diffOffline(ra, dec, params) {
  const epochA = params.epoch_a || EPOCHS[0];
  const epochB = params.epoch_b || EPOCHS[1];
  const channel = clampChannel(params.channel ?? DEFAULT_CHANNEL);
  const threshold = num(params.threshold, 3.0);
  const deltaMonths = epochDeltaMonths(epochA, epochB);
  const baselineMonths = Math.abs(Math.round(deltaMonths));
  const base = { position: { ra, dec }, epoch_a: epochA, epoch_b: epochB, channel, wavelength_um: channelToWavelength(channel), threshold };

  if (baselineMonths === 0) {
    return {
      ...base,
      baseline_months: 0,
      diff_image_base64: generateDiffBase64(ra, dec, epochA, epochB, channel, [], threshold),
      candidates: [],
      status: 'Identical epochs: the subtraction is a flat residual, so nothing can move.',
    };
  }

  const steps = deltaMonths / 6;
  const candidates = generateCandidates(ra, dec, channel, steps).filter((c) => c.sigma >= threshold);
  return {
    ...base,
    baseline_months: baselineMonths,
    diff_image_base64: generateDiffBase64(ra, dec, epochA, epochB, channel, candidates, threshold),
    candidates,
    status: `Difference over a ${baselineMonths}-month baseline at ${threshold.toFixed(1)}σ.`,
  };
}

function seeded(seed) {
  const x = Math.sin(seed) * 43758.5453;
  return x - Math.floor(x);
}

function generateCandidates(ra, dec, channel, steps) {
  const cosDec = Math.max(0.05, Math.cos((dec * Math.PI) / 180));
  const wl = channelToWavelength(channel);
  const dir = Math.sign(steps) || 1;
  const mag = Math.abs(steps);
  const near = (r, d) => angularSeparation(ra, dec, r, d) < 0.8;
  const offsetToSky = (ox, oy) => ({
    // Image x grows westward (RA decreases), image y grows southward.
    ra: Number(((((ra - (ox * SPHEREX_PIXEL_ARCSEC) / 3600 / cosDec) % 360) + 360) % 360).toFixed(6)),
    dec: Number((dec - (oy * SPHEREX_PIXEL_ARCSEC) / 3600).toFixed(6)),
  });
  const out = [];

  if (near(269.4521, 4.6933)) {
    out.push({
      id: 'mover-barnard', name: "Barnard's Star", ...offsetToSky(0, 0),
      shift_arcsec: Number((mag * 5.15).toFixed(2)), shift_angle_deg: 355.6, peak_flux: 1.85, sigma: 14.8,
      channels_detected: 86, simbad_match: "Barnard's Star (V* V2500 Oph)",
      classification: 'Known high proper-motion star (benchmark)', offset_x_px: 0, offset_y_px: 0,
    });
  } else if (near(133.7933, -7.2451)) {
    out.push({
      id: 'mover-wise0855', name: 'WISE 0855-0714', ...offsetToSky(0, 0),
      shift_arcsec: Number((mag * 4.07).toFixed(2)), shift_angle_deg: 274.8,
      peak_flux: Number((Math.abs(wl - 4.6) < 0.4 ? 2.4 : 0.6).toFixed(2)), sigma: Math.abs(wl - 4.6) < 0.4 ? 12.4 : 6.1,
      channels_detected: 34, simbad_match: 'WISE J085510.83-071442.5',
      classification: 'Known Y-type brown dwarf (Planet X analogue)', offset_x_px: 0, offset_y_px: 0,
    });
  }

  // Deterministic synthetic field movers around any position.
  const seed = Math.abs(Math.round(ra * 1000) * 7 + Math.round(dec * 1000) * 13 + channel * 17);
  const count = 2 + Math.floor(seeded(seed) * 4);
  for (let i = 0; i < count; i++) {
    const s = seed + i * 193.3;
    const angle = seeded(s) * 360;
    const rad = (angle * Math.PI) / 180;
    const rate = 1.5 + seeded(s + 1) * 6; // arcsec per 6 months
    const sigma = Number((2.2 + seeded(s + 2) * 7).toFixed(1));
    const dist = 18 + seeded(s + 3) * 34;
    const ox = Math.cos(rad) * dist;
    const oy = Math.sin(rad) * dist;
    out.push({
      id: `cand-${i + 1}`,
      name: `PX-${String(Math.round(seeded(s + 4) * 9000) + 1000)}`,
      ...offsetToSky(ox, oy),
      shift_arcsec: Number((rate * mag).toFixed(2)),
      shift_angle_deg: Number(angle.toFixed(1)),
      peak_flux: Number((0.4 + sigma * 0.2).toFixed(3)),
      sigma,
      channels_detected: Math.max(2, Math.floor(sigma * 1.6)),
      simbad_match: null,
      classification:
        sigma > 6 ? 'Strong mover: possible trans-Neptunian object' : sigma > 4 ? 'Moderate mover: likely asteroid' : 'Marginal: could be a noise artefact',
      offset_x_px: ox,
      offset_y_px: oy,
      direction: dir,
    });
  }
  return out.sort((a, b) => b.sigma - a.sigma);
}

function makeCanvas(w, h) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  return ctx ? { canvas, ctx } : null;
}

/** Channel-dependent false-colour ramp: short λ cool blue, long λ warm gold. */
function rampColor(channel, t) {
  const wl = channelToWavelength(channel);
  const k = Math.min(1, Math.max(0, (wl - 0.75) / 4.25));
  const cool = [90, 190, 255];
  const warm = [255, 176, 84];
  const c = cool.map((v, i) => Math.round(v + (warm[i] - v) * k));
  const a = Math.max(0, Math.min(1, t));
  return `rgba(${c[0]},${c[1]},${c[2]},${a})`;
}

/** Approximate colour of a blackbody, used to tint stars in the image tile. */
function starColor(tempK) {
  if (tempK > 9000) return [170, 200, 255];
  if (tempK > 6500) return [215, 228, 255];
  if (tempK > 5200) return [255, 240, 210];
  if (tempK > 4000) return [255, 205, 140];
  if (tempK > 2500) return [255, 160, 95];
  return [235, 110, 80];
}

/** Relative brightness of a blackbody at λ, normalised to its peak (Wien). */
function planckWeight(wl, tempK) {
  const x = 14388 / (wl * tempK); // hc/λkT with λ in µm
  const peak = 2898 / tempK;
  const xp = 14388 / (peak * tempK);
  const f = (w, xx) => 1 / (Math.pow(w, 5) * (Math.exp(Math.min(xx, 80)) - 1));
  return f(wl, x) / f(peak, xp);
}

function generateCutoutBase64(ra, dec, channel) {
  const W = 160;
  const H = 120;
  const made = makeCanvas(W, H);
  if (!made) return '';
  const { canvas, ctx } = made;
  const wl = channelToWavelength(channel);

  ctx.fillStyle = '#03070e';
  ctx.fillRect(0, 0, W, H);

  // Diffuse zodiacal/galactic glow, brighter at long wavelengths.
  const bg = ctx.createRadialGradient(W * 0.35, H * 0.4, 4, W * 0.5, H * 0.5, W * 0.8);
  bg.addColorStop(0, rampColor(channel, 0.1 + wl * 0.02));
  bg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const seed = Math.abs(Math.round(ra * 1000) * 7 + Math.round(dec * 1000) * 13);
  for (let i = 0; i < 44; i++) {
    const x = seeded(seed + i * 17.1) * W;
    const y = seeded(seed + i * 29.7) * H;
    const temp = 2200 + Math.pow(seeded(seed + i * 41.3), 1.6) * 12000;
    const base = Math.pow(seeded(seed + i * 53.9), 2.6);
    const flux = Math.min(1, base * (0.35 + 0.9 * Math.min(1.5, planckWeight(wl, temp))) + 0.05);
    const [r, g, b] = starColor(temp);
    const rad = 0.9 + flux * 3.4;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, rad * 2.4);
    grad.addColorStop(0, `rgba(255,255,255,${0.4 + flux * 0.6})`);
    grad.addColorStop(0.3, `rgba(${r},${g},${b},${0.35 + flux * 0.6})`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, rad * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Target at the centre, with a faint lock ring.
  const tg = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, 8);
  tg.addColorStop(0, 'rgba(255,255,255,1)');
  tg.addColorStop(0.35, rampColor(channel, 0.95));
  tg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = tg;
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(77,174,162,0.55)';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, 13, 0, Math.PI * 2);
  ctx.stroke();

  return canvas.toDataURL('image/png').split(',')[1];
}

function generateDiffBase64(ra, dec, epochA, epochB, channel, candidates, threshold) {
  const S = 256;
  const made = makeCanvas(S, S);
  if (!made) return '';
  const { canvas, ctx } = made;
  const c = S / 2;

  const bg = ctx.createRadialGradient(c, c, 10, c, c, 160);
  bg.addColorStop(0, '#0b1728');
  bg.addColorStop(0.7, '#060d1a');
  bg.addColorStop(1, '#02050b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, S, S);

  // Read-noise speckle.
  const seed = Math.abs(Math.round(ra * 1000) * 7 + Math.round(dec * 1000) * 13 + channel);
  for (let i = 0; i < 260; i++) {
    const x = seeded(seed + i * 19.3) * S;
    const y = seeded(seed + i * 29.7) * S;
    const v = seeded(seed + i * 41.1);
    ctx.fillStyle = v > 0.5 ? `rgba(45,212,191,${(v - 0.5) * 0.25})` : `rgba(245,158,11,${(0.5 - v) * 0.25})`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  // Residual rings where stationary stars cancelled.
  ctx.strokeStyle = 'rgba(148,163,184,0.14)';
  for (let s = 0; s < 6; s++) {
    ctx.beginPath();
    ctx.arc(c + (seeded(seed + s * 83.1) - 0.5) * 200, c + (seeded(seed + s * 67.9) - 0.5) * 200, 3, 0, Math.PI * 2);
    ctx.stroke();
  }

  if (!candidates.length) {
    ctx.fillStyle = 'rgba(148,163,184,0.7)';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(epochA === epochB ? 'NULL RESIDUAL (Δt = 0)' : `NO MOVERS ≥ ${threshold.toFixed(1)}σ`, c, c - 6);
    ctx.font = '9px monospace';
    ctx.fillText('Stationary sources cancel', c, c + 10);
  }

  candidates.forEach((cand, idx) => {
    const ox = (cand.offset_x_px || 0) * 1.6;
    const oy = (cand.offset_y_px || 0) * 1.6;
    // Position angle runs from north (up) through east (left on the sky).
    const pa = ((cand.shift_angle_deg || 0) * Math.PI) / 180;
    const len = Math.min(26, 4 + cand.shift_arcsec * 1.2);
    const dir = cand.direction || 1;
    const ux = -Math.sin(pa) * (len / 2) * dir;
    const uy = -Math.cos(pa) * (len / 2) * dir;
    const ax = c + ox - ux;
    const ay = c + oy - uy;
    const bx = c + ox + ux;
    const by = c + oy + uy;

    const neg = ctx.createRadialGradient(ax, ay, 1, ax, ay, 10);
    neg.addColorStop(0, '#d97706');
    neg.addColorStop(0.6, 'rgba(217,119,6,0.4)');
    neg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = neg;
    ctx.beginPath();
    ctx.arc(ax, ay, 10, 0, Math.PI * 2);
    ctx.fill();

    const pos = ctx.createRadialGradient(bx, by, 1, bx, by, 12);
    pos.addColorStop(0, '#ffffff');
    pos.addColorStop(0.3, '#2dd4bf');
    pos.addColorStop(0.7, 'rgba(45,212,191,0.35)');
    pos.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = pos;
    ctx.beginPath();
    ctx.arc(bx, by, 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([3, 2]);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
    ctx.setLineDash([]);

    const a = Math.atan2(by - ay, bx - ax);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(bx - 6 * Math.cos(a - Math.PI / 6), by - 6 * Math.sin(a - Math.PI / 6));
    ctx.lineTo(bx - 6 * Math.cos(a + Math.PI / 6), by - 6 * Math.sin(a + Math.PI / 6));
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 9.5px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`#${idx + 1}`, bx + 9, by + 3);
  });

  ctx.textAlign = 'left';
  ctx.fillStyle = '#7dd3fc';
  ctx.font = 'bold 9.5px monospace';
  ctx.fillText(`ΔI = ${epochB} − ${epochA}`, 10, 18);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '9px monospace';
  ctx.fillText(`CH ${channel} · ${channelToWavelength(channel).toFixed(2)} µm · ≥${threshold.toFixed(1)}σ`, 10, 31);

  // 30″ scale bar at the diff image's display scale (6.15″/px × 1.6 zoom).
  const barPx = (30 / SPHEREX_PIXEL_ARCSEC) * 1.6;
  ctx.strokeStyle = '#f1f5f9';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(S - 14 - barPx, S - 16);
  ctx.lineTo(S - 14, S - 16);
  ctx.stroke();
  ctx.fillStyle = '#f1f5f9';
  ctx.font = '8.5px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('30″', S - 14 - barPx / 2, S - 21);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#2dd4bf';
  ctx.fillRect(10, S - 21, 6, 6);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '8px monospace';
  ctx.fillText('+ epoch B', 19, S - 15);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(74, S - 21, 6, 6);
  ctx.fillStyle = '#f8fafc';
  ctx.fillText('− epoch A', 83, S - 15);

  return canvas.toDataURL('image/png').split(',')[1];
}
