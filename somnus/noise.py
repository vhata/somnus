"""Brown noise, generated locally so there is always something to play."""

from __future__ import annotations

import io
import math
import struct
import wave
from functools import lru_cache
from random import Random

RATE = 22050
PEAK = 0.5  # Of full scale. Leaves headroom; the page controls the volume.


def brown_noise(seconds: float, rate: int = RATE, seed: int = 1) -> list[float]:
    """Samples in [-PEAK, PEAK] that loop without a click.

    White noise through a leaky integrator. The tail is cross-faded into the
    head so the last sample leads into the first.
    """
    rng = Random(seed)
    n = int(seconds * rate)
    fade = min(n, rate // 2)
    level = 0.0
    raw: list[float] = []
    for _ in range(n + fade):
        level = 0.995 * level + rng.uniform(-1.0, 1.0)
        raw.append(level)
    out = raw[:n]
    for i in range(fade):
        # Equal-power, because the two ends are uncorrelated.
        angle = (i / fade) * math.pi / 2
        out[i] = raw[i] * math.sin(angle) + raw[n + i] * math.cos(angle)
    scale = PEAK / max(abs(s) for s in out)
    return [s * scale for s in out]


@lru_cache(maxsize=1)
def brown_noise_wav(seconds: float = 30.0) -> bytes:
    """A 16-bit mono WAV of loopable brown noise."""
    samples = brown_noise(seconds)
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(RATE)
        out.writeframes(struct.pack(f"<{len(samples)}h", *(round(s * 32767) for s in samples)))
    return buffer.getvalue()
