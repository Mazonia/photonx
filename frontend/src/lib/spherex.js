/**
 * SPHEREx instrument model: the single source of truth for channel wavelengths.
 *
 * SPHEREx images the sky through 6 detector arrays (bands), each covered by a
 * linear-variable filter that yields 17 spectral channels per band: 102 in all.
 * Band edges and resolving powers follow the SPHEREx mission description
 * (Doré et al. 2014; Crill et al. 2020). Channel centres are spaced
 * logarithmically inside each band, as a constant-R filter produces.
 *
 * Keep this file in sync with backend/services/spherex.py.
 */

export const CHANNELS_PER_BAND = 17;

export const SPHEREX_BANDS = [
  { band: 1, min: 0.75, max: 1.09, R: 39 },
  { band: 2, min: 1.10, max: 1.62, R: 41 },
  { band: 3, min: 1.63, max: 2.41, R: 41 },
  { band: 4, min: 2.42, max: 3.82, R: 35 },
  { band: 5, min: 3.83, max: 4.41, R: 112 },
  { band: 6, min: 4.42, max: 5.0, R: 130 },
];

function buildGrid() {
  const grid = [];
  SPHEREX_BANDS.forEach(({ min, max }) => {
    const ratio = max / min;
    for (let i = 0; i < CHANNELS_PER_BAND; i++) {
      const wl = min * Math.pow(ratio, (i + 0.5) / CHANNELS_PER_BAND);
      grid.push(Math.round(wl * 10000) / 10000);
    }
  });
  return grid;
}

/** 102 channel centre wavelengths in microns, strictly increasing. */
export const SPHEREX_WAVELENGTHS = Object.freeze(buildGrid());

export const CHANNEL_COUNT = SPHEREX_WAVELENGTHS.length; // 102

export function clampChannel(channel) {
  const c = Number.parseInt(channel, 10);
  if (!Number.isFinite(c)) return 0;
  return Math.max(0, Math.min(CHANNEL_COUNT - 1, c));
}

export function channelToWavelength(channel) {
  return SPHEREX_WAVELENGTHS[clampChannel(channel)];
}

export function channelToBand(channel) {
  return SPHEREX_BANDS[Math.floor(clampChannel(channel) / CHANNELS_PER_BAND)];
}

/** Channel whose centre is closest to the requested wavelength (microns). */
export function nearestChannel(wavelengthUm) {
  let best = 0;
  let bestDiff = Infinity;
  SPHEREX_WAVELENGTHS.forEach((wl, i) => {
    const d = Math.abs(wl - wavelengthUm);
    if (d < bestDiff) {
      bestDiff = d;
      best = i;
    }
  });
  return best;
}

export function formatWavelength(um, digits = 2) {
  return `${Number(um).toFixed(digits)} µm`;
}

/**
 * Diagnostic channels used across the UI. Channels are derived from the
 * wavelength grid, so labels can never drift from the data again.
 */
const PRESET_DEFS = [
  { wl: 0.75, short: 'Optical edge', desc: 'Shortest SPHEREx channel: hot stellar photosphere continuum.' },
  { wl: 1.25, short: 'J band', desc: 'J-band equivalent: low-mass stellar continuum and background star anchors.' },
  { wl: 2.3, short: 'CO 2.3', desc: 'CO first-overtone bandhead: cool-star and brown dwarf diagnostic.' },
  { wl: 3.05, short: 'H₂O ice', desc: '3.05 µm water-ice stretch: the strongest ice feature SPHEREx maps.' },
  { wl: 3.3, short: 'PAH 3.3', desc: 'Polycyclic aromatic hydrocarbon C-H stretch: interstellar organics.' },
  { wl: 4.27, short: 'CO₂ ice', desc: 'CO₂ ice asymmetric stretch: protostellar ice mantles and cold outer-system bodies.' },
  { wl: 4.67, short: 'CO ice', desc: 'CO fundamental: volatile ice tracer and brown dwarf thermal window.' },
  { wl: 5.0, short: '5 µm edge', desc: 'Longest SPHEREx channel: cold substellar thermal emission.' },
];

export const CHANNEL_PRESETS = PRESET_DEFS.map((p) => {
  const ch = nearestChannel(p.wl);
  return { ...p, ch, wavelength: SPHEREX_WAVELENGTHS[ch], label: formatWavelength(SPHEREX_WAVELENGTHS[ch]) };
});

export const DEFAULT_CHANNEL = nearestChannel(2.3);
