"""Render checks. They say the noise is not broken, not that it sounds nice."""

from __future__ import annotations

import io
import math
import wave

from somnus.noise import PEAK, RATE, brown_noise, brown_noise_wav


def test_level_is_bounded_and_audible() -> None:
    samples = brown_noise(4.0)
    assert len(samples) == 4 * RATE
    assert all(math.isfinite(s) for s in samples)
    assert max(abs(s) for s in samples) <= PEAK + 1e-9
    rms = math.sqrt(sum(s * s for s in samples) / len(samples))
    assert 0.08 < rms < 0.35


def test_loop_point_is_no_bigger_a_step_than_any_other() -> None:
    samples = brown_noise(4.0)
    steps = [abs(b - a) for a, b in zip(samples, samples[1:], strict=False)]
    seam = abs(samples[0] - samples[-1])
    assert seam <= max(steps)


def test_same_seed_same_noise() -> None:
    assert brown_noise(0.5, seed=3) == brown_noise(0.5, seed=3)
    assert brown_noise(0.5, seed=3) != brown_noise(0.5, seed=4)


def test_wav_is_well_formed() -> None:
    data = brown_noise_wav(2.0)
    with wave.open(io.BytesIO(data)) as wav:
        assert wav.getnchannels() == 1
        assert wav.getsampwidth() == 2
        assert wav.getframerate() == RATE
        assert wav.getnframes() == 2 * RATE
