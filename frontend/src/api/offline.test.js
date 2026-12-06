import { describe, expect, it } from 'vitest';
import { CURATED_TARGETS, epochDeltaMonths, getOfflineResponse } from './offline.js';

describe('offline API models', () => {
  it('lists curated targets', () => {
    const { targets } = getOfflineResponse('/featured', {});
    expect(targets.length).toBe(CURATED_TARGETS.length);
  });

  it('resolves names and coordinates, and throws on unknown names', () => {
    expect(getOfflineResponse('/resolve', { name: "Barnard's Star" }).ra).toBeCloseTo(269.45, 1);
    const coords = getOfflineResponse('/resolve', { name: '83.82 -5.39' });
    expect(coords.ra).toBeCloseTo(83.82, 4);
    expect(() => getOfflineResponse('/resolve', { name: 'zzzz not a thing' })).toThrow();
  });

  it('returns a 102-point spectrum', () => {
    const r = getOfflineResponse('/spectra', { ra: 269.4521, dec: 4.6933, target: "Barnard's Star" });
    expect(r.spectrum).toHaveLength(102);
  });

  it('reports the corrected Barnard’s Star b', () => {
    const r = getOfflineResponse('/enrich', { ra: 269.4521, dec: 4.6933 });
    const b = r.exoplanets.find((p) => p.name === "Barnard's Star b");
    expect(b.orbital_period_days).toBeLessThan(4);
    expect(r.neos_are_sample).toBe(true);
  });

  it('measures epoch baselines in months', () => {
    expect(Math.round(epochDeltaMonths('2025-W18', '2025-W44'))).toBe(6);
    expect(Math.round(epochDeltaMonths('2025-W18', '2026-W44'))).toBe(18);
  });
});
