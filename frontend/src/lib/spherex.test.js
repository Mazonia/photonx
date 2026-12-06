import { describe, expect, it } from 'vitest';
import {
  CHANNEL_COUNT,
  CHANNEL_PRESETS,
  DEFAULT_CHANNEL,
  SPHEREX_WAVELENGTHS,
  channelToBand,
  channelToWavelength,
  clampChannel,
  nearestChannel,
} from './spherex.js';

describe('SPHEREx channel grid', () => {
  it('has 102 strictly increasing channels spanning 0.75–5.0 µm', () => {
    expect(CHANNEL_COUNT).toBe(102);
    for (let i = 1; i < CHANNEL_COUNT; i += 1) expect(SPHEREX_WAVELENGTHS[i]).toBeGreaterThan(SPHEREX_WAVELENGTHS[i - 1]);
    expect(SPHEREX_WAVELENGTHS[0]).toBeGreaterThan(0.75);
    expect(SPHEREX_WAVELENGTHS[101]).toBeLessThan(5.0);
  });

  it('maps channels to the six bands', () => {
    expect(channelToBand(0).band).toBe(1);
    expect(channelToBand(17).band).toBe(2);
    expect(channelToBand(101).band).toBe(6);
  });

  it('clamps out-of-range channels', () => {
    expect(clampChannel(-3)).toBe(0);
    expect(clampChannel(400)).toBe(101);
    expect(channelToWavelength(400)).toBe(SPHEREX_WAVELENGTHS[101]);
  });

  it('defaults to the CO band head near 2.3 µm (same as the backend)', () => {
    expect(DEFAULT_CHANNEL).toBe(48);
    expect(nearestChannel(2.3)).toBe(48);
  });

  it('places each preset on its nearest channel', () => {
    for (const p of CHANNEL_PRESETS) expect(Math.abs(channelToWavelength(p.ch) - p.wl)).toBeLessThan(0.05);
  });
});
