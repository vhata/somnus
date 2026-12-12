// Brown noise, generated at build time so there is always something to play.
// A port of somnus/noise.py. No Node APIs here: the tests run it in the
// Workers runtime.

export const RATE = 22050;
export const PEAK = 0.5; // Of full scale. Leaves headroom; the page sets the volume.

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Samples in [-PEAK, PEAK] that loop without a click: white noise through a
 * leaky integrator, with the tail cross-faded into the head so the last
 * sample leads into the first.
 */
export function brownNoise(seconds, rate = RATE, seed = 1) {
  const random = mulberry32(seed);
  const n = Math.floor(seconds * rate);
  const fade = Math.min(n, Math.floor(rate / 2));
  const raw = new Float64Array(n + fade);
  let level = 0;
  for (let i = 0; i < raw.length; i++) {
    level = 0.995 * level + (random() * 2 - 1);
    raw[i] = level;
  }
  const out = raw.slice(0, n);
  for (let i = 0; i < fade; i++) {
    // Equal-power, because the two ends are uncorrelated.
    const angle = ((i / fade) * Math.PI) / 2;
    out[i] = raw[i] * Math.sin(angle) + raw[n + i] * Math.cos(angle);
  }
  let peak = 0;
  for (const s of out) peak = Math.max(peak, Math.abs(s));
  const scale = PEAK / peak;
  return out.map((s) => s * scale);
}

/** A 16-bit mono WAV file holding `samples`. */
export function wavBytes(samples, rate = RATE) {
  const dataBytes = samples.length * 2;
  const view = new DataView(new ArrayBuffer(44 + dataBytes));
  const ascii = (offset, text) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  ascii(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  ascii(8, "WAVE");
  ascii(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, "data");
  view.setUint32(40, dataBytes, true);
  for (let i = 0; i < samples.length; i++) {
    view.setInt16(44 + i * 2, Math.round(samples[i] * 32767), true);
  }
  return new Uint8Array(view.buffer);
}
