// Render checks. They say the noise is not broken, not that it sounds nice.
import { expect, it } from "vitest";

import { brownNoise, PEAK, RATE, wavBytes } from "../scripts/noise.mjs";

it("level is bounded and audible", () => {
  const samples: Float64Array = brownNoise(4);
  expect(samples.length).toBe(4 * RATE);
  expect(samples.every((s) => Number.isFinite(s))).toBe(true);
  expect(Math.max(...samples.map(Math.abs))).toBeLessThanOrEqual(PEAK + 1e-9);
  const rms = Math.sqrt(samples.reduce((sum, s) => sum + s * s, 0) / samples.length);
  expect(rms).toBeGreaterThan(0.08);
  expect(rms).toBeLessThan(0.35);
});

it("the loop point is no bigger a step than any other", () => {
  const samples: Float64Array = brownNoise(4);
  let largest = 0;
  for (let i = 1; i < samples.length; i++) {
    largest = Math.max(largest, Math.abs(samples[i]! - samples[i - 1]!));
  }
  expect(Math.abs(samples[0]! - samples[samples.length - 1]!)).toBeLessThanOrEqual(largest);
});

it("the same seed gives the same noise", () => {
  expect(brownNoise(0.5, RATE, 3)).toEqual(brownNoise(0.5, RATE, 3));
  expect(brownNoise(0.5, RATE, 3)).not.toEqual(brownNoise(0.5, RATE, 4));
});

it("the WAV header describes the data", () => {
  const bytes: Uint8Array = wavBytes(brownNoise(2));
  const view = new DataView(bytes.buffer);
  const tag = (offset: number) => String.fromCharCode(...bytes.subarray(offset, offset + 4));
  expect([tag(0), tag(8), tag(12), tag(36)]).toEqual(["RIFF", "WAVE", "fmt ", "data"]);
  expect(view.getUint32(4, true)).toBe(bytes.length - 8);
  expect(view.getUint16(22, true)).toBe(1); // mono
  expect(view.getUint32(24, true)).toBe(RATE);
  expect(view.getUint16(34, true)).toBe(16);
  expect(view.getUint32(40, true)).toBe(2 * RATE * 2);
  expect(bytes.length).toBe(44 + 2 * RATE * 2);
});
