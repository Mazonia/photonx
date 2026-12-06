import { describe, expect, it } from 'vitest';
import { airmass, angularSeparation, formatDec, formatRA, moonPhase, skyState, sunAltitude, sunPosition } from './astro.js';

describe('astro helpers', () => {
  it('formats sexagesimal coordinates', () => {
    expect(formatRA(269.4521)).toBe('17h 57m 48.5s');
    expect(formatDec(4.6933)).toBe('+04° 41′ 36″');
    expect(formatDec(-62.6795).startsWith('−') || formatDec(-62.6795).startsWith('-')).toBe(true);
  });

  it('puts the Sun at the tropic of Cancer on the June solstice', () => {
    const { dec } = sunPosition(new Date(Date.UTC(2026, 5, 21, 12)));
    expect(dec).toBeCloseTo(23.44, 1);
  });

  it('knows day from night', () => {
    const noon = sunAltitude(5.6, -0.2, new Date(Date.UTC(2026, 2, 20, 12, 10)));
    const midnight = sunAltitude(5.6, -0.2, new Date(Date.UTC(2026, 2, 20, 0, 10)));
    expect(noon).toBeGreaterThan(75);
    expect(midnight).toBeLessThan(-75);
    expect(skyState(noon)).toBe('day');
    expect(skyState(midnight)).toBe('night');
  });

  it('computes airmass and hides it near the horizon', () => {
    expect(airmass(90)).toBeCloseTo(1, 2);
    expect(airmass(30)).toBeCloseTo(2, 1);
    expect(airmass(2)).toBeNull();
  });

  it('measures angular separation', () => {
    expect(angularSeparation(0, 0, 90, 0)).toBeCloseTo(90, 6);
    expect(angularSeparation(359.5, 0, 0.5, 0)).toBeCloseTo(1, 6);
  });

  it('reports a moon phase between 0 and 1', () => {
    const m = moonPhase(new Date(Date.UTC(2026, 0, 3)));
    expect(m.phase).toBeGreaterThanOrEqual(0);
    expect(m.phase).toBeLessThan(1);
    expect(m.illumination).toBeGreaterThanOrEqual(0);
    expect(m.illumination).toBeLessThanOrEqual(100);
  });
});
