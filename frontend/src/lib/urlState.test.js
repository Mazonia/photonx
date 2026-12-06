import { describe, expect, it } from 'vitest';
import { buildHash, readUrlState } from './urlState.js';

describe('URL state', () => {
  it('round-trips a named target', () => {
    const hash = buildHash({ ra: 269.4521, dec: 4.6933, fov: 1.2, targetName: "Barnard's Star" });
    expect(readUrlState(hash)).toEqual({ ra: 269.4521, dec: 4.6933, fov: 1.2, name: "Barnard's Star" });
  });

  it('omits auto-generated field names', () => {
    expect(buildHash({ ra: 10, dec: 20, fov: 5, targetName: 'Field 10.0, 20.0' })).not.toContain('t=');
  });

  it('wraps RA and rejects impossible declinations', () => {
    expect(readUrlState('#ra=370&dec=0').ra).toBe(10);
    expect(readUrlState('#ra=10&dec=95')).toBeNull();
    expect(readUrlState('#nothing')).toBeNull();
    expect(readUrlState('')).toBeNull();
  });
});
