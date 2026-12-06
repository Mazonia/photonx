/**
 * Small positional-astronomy toolkit (no dependencies).
 *
 * Accuracy targets are "planning grade": arcminutes for the Sun, about a degree
 * for the Moon phase, which is plenty for an observability widget.
 * Keep the formulas in sync with backend/services/observability.py.
 */

const DEG = Math.PI / 180;
const J2000_MS = Date.UTC(2000, 0, 1, 12, 0, 0);
const SYNODIC_MONTH = 29.530588853;
const NEW_MOON_REF_MS = Date.UTC(2000, 0, 6, 18, 14, 0);

export const normalizeDeg = (d) => ((d % 360) + 360) % 360;

export function daysSinceJ2000(date = new Date()) {
  return (date.getTime() - J2000_MS) / 86400000;
}

/** Local sidereal time in degrees. */
export function localSiderealTime(lonDeg, date = new Date()) {
  return normalizeDeg(280.46061837 + 360.98564736629 * daysSinceJ2000(date) + lonDeg);
}

/** Altitude (deg) of an equatorial position for an observer. */
export function altitudeOf(raDeg, decDeg, latDeg, lonDeg, date = new Date()) {
  const ha = (localSiderealTime(lonDeg, date) - raDeg) * DEG;
  const sinAlt =
    Math.sin(decDeg * DEG) * Math.sin(latDeg * DEG) +
    Math.cos(decDeg * DEG) * Math.cos(latDeg * DEG) * Math.cos(ha);
  return Math.asin(Math.max(-1, Math.min(1, sinAlt))) / DEG;
}

/** Low-precision solar RA/Dec (Astronomical Almanac, accurate to ~0.01 deg). */
export function sunPosition(date = new Date()) {
  const n = daysSinceJ2000(date);
  const L = normalizeDeg(280.46 + 0.9856474 * n);
  const g = normalizeDeg(357.528 + 0.9856003 * n) * DEG;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * DEG;
  const eps = (23.439 - 0.0000004 * n) * DEG;
  const ra = normalizeDeg(Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda)) / DEG);
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda)) / DEG;
  return { ra, dec };
}

export function sunAltitude(latDeg, lonDeg, date = new Date()) {
  const { ra, dec } = sunPosition(date);
  return altitudeOf(ra, dec, latDeg, lonDeg, date);
}

/** Pickering (2002) airmass; null when the target is below ~3 deg. */
export function airmass(altDeg) {
  if (altDeg <= 3) return null;
  const x = 1 / (Math.sin(altDeg * DEG) + 0.50572 * Math.pow(altDeg + 6.07995, -1.6364));
  return Math.round(Math.min(x, 12) * 100) / 100;
}

export function moonPhase(date = new Date()) {
  const days = (date.getTime() - NEW_MOON_REF_MS) / 86400000;
  const phase = (((days % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH) / SYNODIC_MONTH;
  const illumination = Math.round((1 - Math.cos(phase * 2 * Math.PI)) * 50);
  let label;
  if (phase < 0.03 || phase > 0.97) label = 'New Moon';
  else if (phase < 0.22) label = 'Waxing Crescent';
  else if (phase < 0.28) label = 'First Quarter';
  else if (phase < 0.47) label = 'Waxing Gibbous';
  else if (phase < 0.53) label = 'Full Moon';
  else if (phase < 0.72) label = 'Waning Gibbous';
  else if (phase < 0.78) label = 'Last Quarter';
  else label = 'Waning Crescent';
  return { phase, illumination, label };
}

/** Twilight classification from the Sun's altitude. */
export function skyState(sunAlt) {
  if (sunAlt > -0.833) return 'day';
  if (sunAlt > -6) return 'civil twilight';
  if (sunAlt > -12) return 'nautical twilight';
  if (sunAlt > -18) return 'astronomical twilight';
  return 'night';
}

/** Great-circle separation in degrees. */
export function angularSeparation(ra1, dec1, ra2, dec2) {
  const d1 = dec1 * DEG;
  const d2 = dec2 * DEG;
  const dra = (ra2 - ra1) * DEG;
  const a = Math.sin((d2 - d1) / 2) ** 2 + Math.cos(d1) * Math.cos(d2) * Math.sin(dra / 2) ** 2;
  return (2 * Math.asin(Math.min(1, Math.sqrt(a)))) / DEG;
}

const pad = (n, w = 2) => String(n).padStart(w, '0');

/** 269.4521 -> "17h 57m 48.5s" */
export function formatRA(raDeg, secDigits = 1) {
  let total = normalizeDeg(raDeg) / 15;
  let h = Math.floor(total);
  let m = Math.floor((total - h) * 60);
  let s = ((total - h) * 60 - m) * 60;
  if (Number(s.toFixed(secDigits)) >= 60) {
    s = 0;
    m += 1;
  }
  if (m >= 60) {
    m = 0;
    h = (h + 1) % 24;
  }
  const sStr = s.toFixed(secDigits).padStart(secDigits ? 3 + secDigits : 2, '0');
  return `${pad(h)}h ${pad(m)}m ${sStr}s`;
}

/** 4.6933 -> "+04° 41′ 36″" */
export function formatDec(decDeg, secDigits = 0) {
  const sign = decDeg < 0 ? '−' : '+';
  const abs = Math.abs(decDeg);
  let d = Math.floor(abs);
  let m = Math.floor((abs - d) * 60);
  let s = ((abs - d) * 60 - m) * 60;
  if (Number(s.toFixed(secDigits)) >= 60) {
    s = 0;
    m += 1;
  }
  if (m >= 60) {
    m = 0;
    d += 1;
  }
  const sStr = s.toFixed(secDigits).padStart(secDigits ? 3 + secDigits : 2, '0');
  return `${sign}${pad(d)}° ${pad(m)}′ ${sStr}″`;
}

export function formatDegrees(v, digits = 4, signed = false) {
  const str = Math.abs(v).toFixed(digits);
  if (!signed) return `${v < 0 ? '−' : ''}${str}°`;
  return `${v < 0 ? '−' : '+'}${str}°`;
}

/** Human scale for an angle given in arcseconds. */
export function formatAngle(arcsec) {
  if (arcsec >= 3600) return `${(arcsec / 3600).toFixed(arcsec >= 36000 ? 0 : 1)}°`;
  if (arcsec >= 60) return `${(arcsec / 60).toFixed(arcsec >= 600 ? 0 : 1)}′`;
  return `${arcsec.toFixed(arcsec >= 10 ? 0 : 1)}″`;
}
