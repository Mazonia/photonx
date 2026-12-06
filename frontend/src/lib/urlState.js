/**
 * Shareable view state in the URL hash: #ra=269.4521&dec=4.6933&fov=1.2&t=Barnard's%20Star
 * A hash (not a query string) keeps GitHub Pages happy and never hits the server.
 */

export function readUrlState(hash = typeof window !== 'undefined' ? window.location.hash : '') {
  if (!hash || hash.length < 2) return null;
  const params = new URLSearchParams(hash.slice(1));
  const ra = Number.parseFloat(params.get('ra'));
  const dec = Number.parseFloat(params.get('dec'));
  if (!Number.isFinite(ra) || !Number.isFinite(dec) || dec < -90 || dec > 90) return null;
  const fov = Number.parseFloat(params.get('fov'));
  return {
    ra: ((ra % 360) + 360) % 360,
    dec,
    fov: Number.isFinite(fov) ? fov : undefined,
    name: params.get('t') || undefined,
  };
}

export function buildHash({ ra, dec, fov, targetName }) {
  const params = new URLSearchParams();
  params.set('ra', ra.toFixed(4));
  params.set('dec', dec.toFixed(4));
  params.set('fov', fov < 1 ? fov.toFixed(3) : fov.toFixed(2));
  if (targetName && !targetName.startsWith('Field ')) params.set('t', targetName);
  return `#${params.toString()}`;
}

export function writeUrlState(state) {
  if (typeof window === 'undefined') return;
  const hash = buildHash(state);
  if (hash !== window.location.hash) {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${hash}`);
  }
}

export function shareUrl(state) {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}${window.location.pathname}${buildHash(state)}`;
}
