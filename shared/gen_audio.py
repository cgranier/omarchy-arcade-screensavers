#!/usr/bin/env python3
"""
Procedurally synthesizes the Omarchy Arcade 8-bit chiptune SFX pack (WAV)
and original NES-style looping BGM soundtrack (OGG/WAV) — zero external assets.
"""

import math
import pathlib
import random
import struct
import subprocess
import wave

SAMPLE_RATE = 48000
ROOT = pathlib.Path(__file__).resolve().parent
AUDIO_DIR = ROOT / "audio"
SFX_DIR = AUDIO_DIR / "sfx"


def note_freq(midi: int) -> float:
    return 440.0 * (2.0 ** ((midi - 69) / 12.0))


def osc(wave_type: str, phase: float, rng_val: float = 0.0) -> float:
    p = phase % 1.0
    if wave_type == "pulse25":
        return 1.0 if p < 0.25 else -1.0
    if wave_type == "pulse12":
        return 1.0 if p < 0.125 else -1.0
    if wave_type == "square":
        return 1.0 if p < 0.5 else -1.0
    if wave_type == "triangle":
        return 4.0 * abs(p - 0.5) - 1.0
    if wave_type == "sawtooth":
        return 2.0 * p - 1.0
    if wave_type == "noise":
        return rng_val
    return math.sin(2.0 * math.pi * p)


def add_tone(
    buf: list[float],
    t_start: float,
    f0: float,
    f1: float,
    dur: float,
    wave_type: str = "square",
    vol: float = 0.25,
    decay_floor: float = 0.01,
    vibrato_hz: float = 0.0,
    vibrato_depth: float = 0.0,
) -> None:
    start_idx = int(t_start * SAMPLE_RATE)
    n_samples = max(1, int(dur * SAMPLE_RATE))
    f0 = max(28.0, f0)
    f1 = max(28.0, f1)
    phase = 0.0
    rng = random.Random(int(t_start * 1000) + int(f0))
    noise_hold = 0.0
    for i in range(n_samples):
        idx = start_idx + i
        if idx < 0 or idx >= len(buf):
            continue
        frac = i / n_samples
        freq = f0 * ((f1 / f0) ** frac)
        if vibrato_hz > 0.0 and frac > 0.25:
            freq *= 1.0 + vibrato_depth * math.sin(2.0 * math.pi * vibrato_hz * (i / SAMPLE_RATE))
        phase += freq / SAMPLE_RATE
        if wave_type == "noise" and i % 6 == 0:
            noise_hold = rng.uniform(-1.0, 1.0)
        attack = min(1.0, i / max(1, int(0.0025 * SAMPLE_RATE)))
        release = min(1.0, (n_samples - i) / max(1, int(0.006 * SAMPLE_RATE)))
        env = attack * release * (decay_floor ** frac)
        buf[idx] += osc(wave_type, phase, noise_hold) * vol * env


def write_wav(path: pathlib.Path, buf: list[float], gain: float = 1.0) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        out = bytearray()
        for s in buf:
            v = math.tanh(s * gain)
            sample = int(max(-1.0, min(1.0, v)) * 31500)
            out.extend(struct.pack("<hh", sample, sample))
        wf.writeframes(bytes(out))


def make_sfx(name: str, dur: float, builder) -> None:
    buf = [0.0] * int(dur * SAMPLE_RATE)
    builder(buf)
    write_wav(SFX_DIR / f"{name}.wav", buf, gain=1.15)


def generate_sfx_pack() -> None:
    SFX_DIR.mkdir(parents=True, exist_ok=True)

    make_sfx("move", 0.05, lambda b: add_tone(b, 0.0, 240, 275, 0.032, "triangle", 0.30, 0.05))
    make_sfx("rotate", 0.07, lambda b: add_tone(b, 0.0, 380, 540, 0.052, "pulse25", 0.28, 0.03))
    make_sfx("hold", 0.10, lambda b: (
        add_tone(b, 0.0, 310, 440, 0.075, "triangle", 0.32, 0.04),
        add_tone(b, 0.03, 440, 587, 0.06, "pulse25", 0.18, 0.04),
    ))
    make_sfx("drop", 0.11, lambda b: (
        add_tone(b, 0.0, 210, 68, 0.085, "sawtooth", 0.34, 0.02),
        add_tone(b, 0.0, 420, 120, 0.04, "noise", 0.16, 0.01),
    ))
    make_sfx("lock", 0.06, lambda b: add_tone(b, 0.0, 145, 92, 0.042, "triangle", 0.26, 0.04))

    make_sfx("clear1", 0.16, lambda b: (
        add_tone(b, 0.0, 440, 659, 0.11, "pulse25", 0.32, 0.03),
        add_tone(b, 0.04, 659, 880, 0.10, "pulse12", 0.20, 0.03),
    ))
    make_sfx("clear2", 0.22, lambda b: (
        add_tone(b, 0.00, 440, 587, 0.09, "pulse25", 0.32, 0.03),
        add_tone(b, 0.07, 587, 880, 0.12, "pulse25", 0.34, 0.02),
    ))
    make_sfx("clear3", 0.28, lambda b: (
        add_tone(b, 0.00, 523, 659, 0.085, "pulse25", 0.32, 0.03),
        add_tone(b, 0.06, 659, 784, 0.085, "pulse25", 0.32, 0.03),
        add_tone(b, 0.12, 784, 1046, 0.14, "pulse25", 0.36, 0.02),
    ))
    make_sfx("tetris", 0.48, lambda b: (
        add_tone(b, 0.00, 523, 523, 0.08, "pulse25", 0.34, 0.08),
        add_tone(b, 0.06, 659, 659, 0.08, "pulse25", 0.34, 0.08),
        add_tone(b, 0.12, 784, 784, 0.08, "pulse25", 0.36, 0.08),
        add_tone(b, 0.18, 1046, 1318, 0.26, "pulse25", 0.40, 0.02, 10.0, 0.015),
        add_tone(b, 0.18, 523, 659, 0.24, "triangle", 0.26, 0.04),
    ))
    make_sfx("tspin", 0.44, lambda b: (
        add_tone(b, 0.00, 587, 880, 0.07, "pulse12", 0.34, 0.04),
        add_tone(b, 0.06, 784, 1174, 0.09, "pulse25", 0.36, 0.03),
        add_tone(b, 0.14, 1174, 1568, 0.24, "pulse25", 0.38, 0.02, 12.0, 0.015),
    ))
    make_sfx("levelup", 0.38, lambda b: (
        add_tone(b, 0.00, 440, 440, 0.08, "triangle", 0.34, 0.06),
        add_tone(b, 0.08, 554, 554, 0.08, "triangle", 0.34, 0.06),
        add_tone(b, 0.16, 659, 880, 0.18, "pulse25", 0.34, 0.03),
    ))
    make_sfx("dropin", 0.38, lambda b: (
        add_tone(b, 0.00, 523, 523, 0.075, "pulse25", 0.34, 0.08),
        add_tone(b, 0.07, 659, 659, 0.075, "pulse25", 0.34, 0.08),
        add_tone(b, 0.14, 784, 1046, 0.18, "pulse25", 0.38, 0.03),
        add_tone(b, 0.14, 261, 523, 0.16, "triangle", 0.22, 0.05),
    ))
    make_sfx("gameover", 0.55, lambda b: (
        add_tone(b, 0.00, 392, 261, 0.15, "sawtooth", 0.30, 0.06),
        add_tone(b, 0.14, 261, 185, 0.16, "sawtooth", 0.30, 0.06),
        add_tone(b, 0.28, 185, 92, 0.25, "sawtooth", 0.32, 0.02),
    ))

    # Platformer SFX pack
    make_sfx("jump", 0.12, lambda b: add_tone(b, 0.0, 240, 540, 0.095, "pulse25", 0.32, 0.03))
    make_sfx("doublejump", 0.13, lambda b: add_tone(b, 0.0, 420, 820, 0.105, "pulse25", 0.32, 0.03))
    make_sfx("swim", 0.11, lambda b: add_tone(b, 0.0, 200, 360, 0.085, "triangle", 0.34, 0.04))
    make_sfx("dash", 0.14, lambda b: (
        add_tone(b, 0.0, 540, 140, 0.11, "sawtooth", 0.30, 0.02),
        add_tone(b, 0.0, 720, 240, 0.06, "noise", 0.14, 0.01),
    ))
    make_sfx("spring", 0.20, lambda b: add_tone(b, 0.0, 220, 920, 0.17, "pulse25", 0.34, 0.02))
    make_sfx("pkg", 0.11, lambda b: add_tone(b, 0.0, 740, 1080, 0.08, "pulse12", 0.28, 0.03))
    make_sfx("stomp", 0.16, lambda b: (
        add_tone(b, 0.00, 320, 140, 0.075, "pulse25", 0.34, 0.03),
        add_tone(b, 0.04, 480, 740, 0.09, "pulse25", 0.28, 0.03),
    ))
    make_sfx("clock", 0.18, lambda b: (
        add_tone(b, 0.00, 1046, 1046, 0.065, "triangle", 0.34, 0.06),
        add_tone(b, 0.055, 1318, 1318, 0.09, "triangle", 0.32, 0.04),
    ))
    make_sfx("bosshit", 0.22, lambda b: (
        add_tone(b, 0.00, 160, 55, 0.16, "sawtooth", 0.38, 0.02),
        add_tone(b, 0.05, 640, 980, 0.12, "pulse25", 0.32, 0.03),
    ))
    make_sfx("bossko", 0.65, lambda b: (
        add_tone(b, 0.00, 180, 42, 0.34, "sawtooth", 0.38, 0.02),
        add_tone(b, 0.10, 523, 523, 0.09, "pulse25", 0.32, 0.06),
        add_tone(b, 0.19, 659, 659, 0.09, "pulse25", 0.32, 0.06),
        add_tone(b, 0.28, 784, 784, 0.09, "pulse25", 0.34, 0.06),
        add_tone(b, 0.37, 1046, 1046, 0.24, "pulse25", 0.38, 0.03, 9.0, 0.015),
    ))
    make_sfx("victory", 0.56, lambda b: (
        add_tone(b, 0.00, 523, 523, 0.08, "pulse25", 0.32, 0.06),
        add_tone(b, 0.08, 659, 659, 0.08, "pulse25", 0.32, 0.06),
        add_tone(b, 0.16, 784, 784, 0.08, "pulse25", 0.34, 0.06),
        add_tone(b, 0.24, 1046, 1318, 0.26, "pulse25", 0.38, 0.03, 9.0, 0.014),
    ))
    make_sfx("hurt", 0.18, lambda b: add_tone(b, 0.0, 230, 82, 0.15, "sawtooth", 0.34, 0.02))

    print(f"Generated 25 8-bit SFX WAVs in {SFX_DIR}")


def generate_bgm() -> None:
    """
    Original 16-bar 138 BPM NES-style chiptune arcade loop ("HYPR-PULSE"):
      - A-section (bars 0-7): energetic A-minor -> F -> C -> G/E arcade theme
      - B-section (bars 8-15): bright F -> G -> Am -> E7 lift + seamless turnaround
    """
    bpm = 138.0
    step_sec = 60.0 / bpm / 4.0  # 16th note
    total_steps = 16 * 16        # 16 bars = 256 sixteenth notes (~27.8s loop)
    dur = total_steps * step_sec
    buf = [0.0] * int(round(dur * SAMPLE_RATE))

    # Chord progression per bar (16 bars): (root_midi, chord_triad_offsets)
    chords = [
        (57, [0, 3, 7]),   # 0: Am
        (57, [0, 3, 7]),   # 1: Am
        (53, [0, 4, 7]),   # 2: F
        (55, [0, 4, 7]),   # 3: G
        (60, [0, 4, 7]),   # 4: C
        (55, [0, 4, 7]),   # 5: G
        (57, [0, 3, 7]),   # 6: Am
        (52, [0, 4, 7]),   # 7: E
        (53, [0, 4, 7]),   # 8: F (B-section lift!)
        (55, [0, 4, 7]),   # 9: G
        (60, [0, 4, 7]),   # 10: C
        (57, [0, 3, 7]),   # 11: Am
        (50, [0, 3, 7]),   # 12: Dm
        (53, [0, 4, 7]),   # 13: F
        (52, [0, 4, 7]),   # 14: E
        (52, [0, 4, 7]),   # 15: E turnaround
    ]

    # Lead melody per bar: list of (step_in_bar, midi_note, length_in_16ths)
    melody_bars = [
        # Bar 0-3 (Theme A1)
        [(0, 76, 4), (4, 72, 2), (6, 74, 2), (8, 76, 3), (11, 79, 3), (14, 76, 2)],
        [(0, 74, 4), (4, 72, 2), (6, 71, 2), (8, 69, 6), (14, 72, 2)],
        [(0, 77, 4), (4, 76, 2), (6, 74, 2), (8, 72, 4), (12, 74, 4)],
        [(0, 79, 4), (4, 77, 2), (6, 76, 2), (8, 74, 6), (14, 71, 2)],
        # Bar 4-7 (Theme A2)
        [(0, 72, 3), (3, 76, 3), (6, 79, 2), (8, 84, 4), (12, 83, 2), (14, 79, 2)],
        [(0, 79, 4), (4, 77, 2), (6, 74, 2), (8, 71, 4), (12, 74, 4)],
        [(0, 76, 3), (3, 72, 3), (6, 69, 2), (8, 72, 4), (12, 76, 4)],
        [(0, 76, 4), (4, 74, 2), (6, 71, 2), (8, 76, 6), (14, 79, 2)],
        # Bar 8-11 (Theme B1 — upbeat chorus!)
        [(0, 81, 4), (4, 79, 2), (6, 77, 2), (8, 76, 4), (12, 77, 4)],
        [(0, 79, 4), (4, 77, 2), (6, 74, 2), (8, 79, 6), (14, 81, 2)],
        [(0, 84, 4), (4, 83, 2), (6, 79, 2), (8, 76, 4), (12, 79, 4)],
        [(0, 81, 3), (3, 79, 3), (6, 76, 2), (8, 72, 6), (14, 74, 2)],
        # Bar 12-15 (Theme B2 — climbing turnaround!)
        [(0, 74, 3), (3, 77, 3), (6, 81, 2), (8, 79, 4), (12, 77, 4)],
        [(0, 77, 4), (4, 76, 2), (6, 74, 2), (8, 72, 4), (12, 76, 4)],
        [(0, 76, 3), (3, 79, 3), (6, 80, 2), (8, 83, 4), (12, 80, 4)],
        [(0, 83, 2), (2, 80, 2), (4, 76, 2), (6, 71, 2), (8, 76, 4), (12, 74, 2), (14, 71, 2)],
    ]

    for bar in range(16):
        root, triad = chords[bar]
        bar_step = bar * 16

        # 1. Lead melody (25% duty NES pulse wave)
        for s_off, midi, length in melody_bars[bar]:
            t = (bar_step + s_off) * step_sec
            f = note_freq(midi)
            add_tone(buf, t, f, f, length * step_sec * 0.92, "pulse25", 0.145, 0.22, vibrato_hz=5.8, vibrato_depth=0.008)

        # 2. Sparkling 16th-note chiptune arpeggio (12.5% duty pulse, low volume)
        for s in range(16):
            if s % 2 == 0:
                arp_idx = (s // 2) % 3
                arp_midi = root + triad[arp_idx] + (12 if (s // 2) % 4 == 3 else 0)
                f = note_freq(arp_midi)
                add_tone(buf, (bar_step + s) * step_sec, f, f, step_sec * 1.4, "pulse12", 0.052, 0.15)

        # 3. Bouncy NES triangle octave bassline (8th notes)
        for e in range(8):
            s = e * 2
            bass_midi = root - 12 + (12 if e % 2 == 1 else 0)
            if e == 6:
                bass_midi = root - 12 + triad[2]
            f = note_freq(bass_midi)
            add_tone(buf, (bar_step + s) * step_sec, f, f, step_sec * 1.85, "triangle", 0.22, 0.35)

        # 4. Crisp 8-bit drum groove (kick on 0/8/10, snare on 4/12, hi-hat on off-beats)
        for s in range(16):
            t = (bar_step + s) * step_sec
            if s in (0, 8, 10):
                add_tone(buf, t, 155, 42, 0.075, "triangle", 0.24, 0.01)
            if s in (4, 12):
                add_tone(buf, t, 320, 140, 0.085, "noise", 0.13, 0.01)
                add_tone(buf, t, 210, 110, 0.05, "triangle", 0.11, 0.02)
            elif s % 2 == 1:
                add_tone(buf, t, 900, 600, 0.026, "noise", 0.045, 0.01)

    wav_tmp = AUDIO_DIR / "bgm_hypr_blocks.wav"
    ogg_out = AUDIO_DIR / "bgm_hypr_blocks.ogg"
    write_wav(wav_tmp, buf, gain=1.05)

    # Compress BGM to compact high-quality OGG Vorbis (~300KB instead of 2.5MB WAV)
    res = subprocess.run(
        ["ffmpeg", "-y", "-i", str(wav_tmp), "-c:a", "libvorbis", "-q:a", "4", str(ogg_out)],
        capture_output=True, text=True
    )
    if res.returncode == 0 and ogg_out.is_file():
        wav_tmp.unlink()
        print(f"Generated 8-bit soundtrack {ogg_out} ({ogg_out.stat().st_size:,} bytes, {dur:.2f}s seamless loop)")
    else:
        print(f"Generated 8-bit soundtrack {wav_tmp} ({wav_tmp.stat().st_size:,} bytes, {dur:.2f}s seamless loop)")


def generate_bgm_platformer() -> None:
    """
    Bright 16-bar 146 BPM C-major NES overworld/speedrun chiptune loop ("OMARCHY RUN").
    """
    bpm = 146.0
    step_sec = 60.0 / bpm / 4.0
    total_steps = 16 * 16
    dur = total_steps * step_sec
    buf = [0.0] * int(round(dur * SAMPLE_RATE))

    chords = [
        (60, [0, 4, 7]), (60, [0, 4, 7]), (55, [0, 4, 7]), (57, [0, 3, 7]),
        (53, [0, 4, 7]), (60, [0, 4, 7]), (50, [0, 3, 7]), (55, [0, 4, 7]),
        (53, [0, 4, 7]), (55, [0, 4, 7]), (60, [0, 4, 7]), (57, [0, 3, 7]),
        (53, [0, 4, 7]), (55, [0, 4, 7]), (60, [0, 4, 7]), (55, [0, 4, 7]),
    ]
    melody = [
        [(0, 76, 2), (2, 79, 2), (4, 84, 4), (8, 83, 2), (10, 79, 2), (12, 76, 4)],
        [(0, 72, 2), (2, 74, 2), (4, 76, 4), (8, 79, 4), (12, 76, 4)],
        [(0, 79, 3), (3, 77, 3), (6, 74, 2), (8, 79, 4), (12, 83, 4)],
        [(0, 81, 3), (3, 79, 3), (6, 76, 2), (8, 72, 6), (14, 76, 2)],
        [(0, 77, 4), (4, 81, 2), (6, 79, 2), (8, 77, 4), (12, 76, 4)],
        [(0, 76, 2), (2, 79, 2), (4, 84, 4), (8, 79, 4), (12, 76, 4)],
        [(0, 74, 3), (3, 77, 3), (6, 81, 2), (8, 79, 4), (12, 77, 4)],
        [(0, 79, 4), (4, 74, 2), (6, 71, 2), (8, 74, 4), (12, 79, 4)],
        # B-section bright hero sprint!
        [(0, 81, 2), (2, 81, 2), (4, 84, 4), (8, 81, 2), (10, 79, 2), (12, 77, 4)],
        [(0, 79, 2), (2, 83, 2), (4, 86, 4), (8, 83, 2), (10, 79, 2), (12, 74, 4)],
        [(0, 84, 3), (3, 83, 3), (6, 79, 2), (8, 76, 4), (12, 79, 4)],
        [(0, 81, 4), (4, 79, 2), (6, 76, 2), (8, 72, 4), (12, 76, 4)],
        [(0, 77, 2), (2, 81, 2), (4, 84, 4), (8, 81, 4), (12, 77, 4)],
        [(0, 79, 2), (2, 83, 2), (4, 86, 4), (8, 83, 4), (12, 79, 4)],
        [(0, 84, 4), (4, 79, 2), (6, 76, 2), (8, 84, 4), (12, 88, 4)],
        [(0, 86, 2), (2, 83, 2), (4, 79, 2), (6, 74, 2), (8, 79, 4), (12, 74, 4)],
    ]

    for bar in range(16):
        root, triad = chords[bar]
        bs = bar * 16
        for off, midi, ln in melody[bar]:
            f = note_freq(midi)
            add_tone(buf, (bs + off) * step_sec, f, f, ln * step_sec * 0.9, "pulse25", 0.145, 0.22, 6.2, 0.008)
        for s in range(0, 16, 2):
            e = s // 2
            bm = root - 12 + (triad[2] if e == 6 else (12 if e % 2 == 1 else 0))
            add_tone(buf, (bs + s) * step_sec, note_freq(bm), note_freq(bm), step_sec * 1.8, "triangle", 0.21, 0.35)
            am = root + triad[e % 3] + (12 if e % 4 == 3 else 0)
            add_tone(buf, (bs + s) * step_sec, note_freq(am), note_freq(am), step_sec * 1.2, "pulse12", 0.05, 0.14)
        for s in range(16):
            t = (bs + s) * step_sec
            if s in (0, 6, 8):
                add_tone(buf, t, 160, 44, 0.07, "triangle", 0.22, 0.01)
            if s in (4, 12):
                add_tone(buf, t, 340, 140, 0.08, "noise", 0.12, 0.01)
            elif s % 2 == 1:
                add_tone(buf, t, 950, 640, 0.024, "noise", 0.04, 0.01)

    wav_tmp = AUDIO_DIR / "bgm_platformer.wav"
    ogg_out = AUDIO_DIR / "bgm_platformer.ogg"
    write_wav(wav_tmp, buf, gain=1.05)
    res = subprocess.run(
        ["ffmpeg", "-y", "-i", str(wav_tmp), "-c:a", "libvorbis", "-q:a", "4", str(ogg_out)],
        capture_output=True, text=True
    )
    if res.returncode == 0 and ogg_out.is_file():
        wav_tmp.unlink()
        print(f"Generated 8-bit soundtrack {ogg_out} ({ogg_out.stat().st_size:,} bytes, {dur:.2f}s seamless loop)")


def generate_bgm_arcade() -> None:
    """Bouncy 16-bar 144 BPM classic arcade chiptune loop (O-Maze, Defenders, Breakout, Pinball)."""
    bpm = 144.0
    step_sec = 60.0 / bpm / 4.0
    total_steps = 16 * 16
    dur = total_steps * step_sec
    buf = [0.0] * int(round(dur * SAMPLE_RATE))

    chords = [
        (55, [0, 4, 7]), (55, [0, 4, 7]), (60, [0, 4, 7]), (62, [0, 4, 7]),
        (52, [0, 3, 7]), (60, [0, 4, 7]), (57, [0, 3, 7]), (62, [0, 4, 7]),
        (60, [0, 4, 7]), (62, [0, 4, 7]), (55, [0, 4, 7]), (52, [0, 3, 7]),
        (57, [0, 3, 7]), (60, [0, 4, 7]), (62, [0, 4, 7]), (62, [0, 4, 7]),
    ]
    melody = [
        [(0, 79, 2), (2, 83, 2), (4, 86, 4), (8, 83, 2), (10, 79, 2), (12, 74, 4)],
        [(0, 79, 3), (3, 81, 3), (6, 83, 2), (8, 79, 4), (12, 74, 4)],
        [(0, 84, 4), (4, 83, 2), (6, 79, 2), (8, 76, 4), (12, 79, 4)],
        [(0, 81, 3), (3, 83, 3), (6, 86, 2), (8, 81, 6), (14, 79, 2)],
        [(0, 76, 4), (4, 79, 2), (6, 83, 2), (8, 79, 4), (12, 76, 4)],
        [(0, 84, 3), (3, 81, 3), (6, 79, 2), (8, 76, 4), (12, 79, 4)],
        [(0, 81, 4), (4, 79, 2), (6, 76, 2), (8, 72, 4), (12, 76, 4)],
        [(0, 74, 2), (2, 78, 2), (4, 81, 4), (8, 86, 4), (12, 81, 4)],
        [(0, 84, 2), (2, 84, 2), (4, 88, 4), (8, 84, 2), (10, 83, 2), (12, 79, 4)],
        [(0, 86, 4), (4, 83, 2), (6, 81, 2), (8, 78, 4), (12, 81, 4)],
        [(0, 83, 3), (3, 86, 3), (6, 91, 2), (8, 86, 4), (12, 83, 4)],
        [(0, 79, 4), (4, 76, 2), (6, 79, 2), (8, 83, 4), (12, 79, 4)],
        [(0, 81, 2), (2, 84, 2), (4, 88, 4), (8, 84, 4), (12, 81, 4)],
        [(0, 84, 3), (3, 83, 3), (6, 79, 2), (8, 76, 4), (12, 84, 4)],
        [(0, 86, 4), (4, 81, 2), (6, 78, 2), (8, 86, 4), (12, 88, 4)],
        [(0, 86, 2), (2, 83, 2), (4, 81, 2), (6, 78, 2), (8, 74, 4), (12, 78, 4)],
    ]

    for bar in range(16):
        root, triad = chords[bar]
        bs = bar * 16
        for off, midi, ln in melody[bar]:
            f = note_freq(midi)
            add_tone(buf, (bs + off) * step_sec, f, f, ln * step_sec * 0.88, "pulse25", 0.14, 0.22, 6.0, 0.008)
        for s in range(0, 16, 2):
            e = s // 2
            bm = root - 12 + (triad[2] if e == 7 else (12 if e % 2 == 1 else 0))
            add_tone(buf, (bs + s) * step_sec, note_freq(bm), note_freq(bm), step_sec * 1.75, "triangle", 0.21, 0.35)
            am = root + triad[e % 3] + 12
            add_tone(buf, (bs + s) * step_sec, note_freq(am), note_freq(am), step_sec * 1.1, "pulse12", 0.045, 0.14)
        for s in range(16):
            t = (bs + s) * step_sec
            if s in (0, 8, 10): add_tone(buf, t, 158, 42, 0.07, "triangle", 0.22, 0.01)
            if s in (4, 12): add_tone(buf, t, 330, 130, 0.08, "noise", 0.12, 0.01)
            elif s % 2 == 1: add_tone(buf, t, 980, 650, 0.024, "noise", 0.04, 0.01)

    wav_tmp = AUDIO_DIR / "bgm_arcade.wav"
    ogg_out = AUDIO_DIR / "bgm_arcade.ogg"
    write_wav(wav_tmp, buf, gain=1.05)
    res = subprocess.run(["ffmpeg", "-y", "-i", str(wav_tmp), "-c:a", "libvorbis", "-q:a", "4", str(ogg_out)], capture_output=True, text=True)
    if res.returncode == 0 and ogg_out.is_file():
        wav_tmp.unlink()
        print(f"Generated 8-bit soundtrack {ogg_out} ({ogg_out.stat().st_size:,} bytes, {dur:.2f}s seamless loop)")


def generate_bgm_synth() -> None:
    """Driving 16-bar 132 BPM OutRun / Synthwave chiptune loop (Kernel Flight & Wayland Drift)."""
    bpm = 132.0
    step_sec = 60.0 / bpm / 4.0
    total_steps = 16 * 16
    dur = total_steps * step_sec
    buf = [0.0] * int(round(dur * SAMPLE_RATE))

    chords = [
        (50, [0, 3, 7]), (50, [0, 3, 7]), (46, [0, 4, 7]), (48, [0, 4, 7]),
        (50, [0, 3, 7]), (50, [0, 3, 7]), (45, [0, 3, 7]), (48, [0, 4, 7]),
        (46, [0, 4, 7]), (48, [0, 4, 7]), (53, [0, 4, 7]), (50, [0, 3, 7]),
        (46, [0, 4, 7]), (48, [0, 4, 7]), (45, [0, 4, 7]), (45, [0, 4, 7]),
    ]
    melody = [
        [(0, 74, 6), (6, 77, 2), (8, 81, 6), (14, 79, 2)],
        [(0, 77, 4), (4, 74, 4), (8, 72, 6), (14, 74, 2)],
        [(0, 70, 6), (6, 74, 2), (8, 77, 6), (14, 74, 2)],
        [(0, 72, 4), (4, 76, 4), (8, 79, 8)],
        [(0, 74, 4), (4, 77, 4), (8, 81, 4), (12, 86, 4)],
        [(0, 84, 4), (4, 81, 4), (8, 77, 8)],
        [(0, 76, 6), (6, 79, 2), (8, 81, 8)],
        [(0, 79, 4), (4, 76, 4), (8, 72, 4), (12, 76, 4)],
        [(0, 82, 6), (6, 81, 2), (8, 77, 4), (12, 74, 4)],
        [(0, 79, 6), (6, 77, 2), (8, 76, 4), (12, 72, 4)],
        [(0, 81, 4), (4, 84, 4), (8, 89, 6), (14, 86, 2)],
        [(0, 86, 6), (6, 84, 2), (8, 81, 8)],
        [(0, 82, 4), (4, 81, 4), (8, 77, 4), (12, 82, 4)],
        [(0, 84, 4), (4, 79, 4), (8, 76, 4), (12, 79, 4)],
        [(0, 81, 6), (6, 79, 2), (8, 76, 4), (12, 73, 4)],
        [(0, 76, 4), (4, 79, 4), (8, 81, 4), (12, 73, 4)],
    ]

    for bar in range(16):
        root, triad = chords[bar]
        bs = bar * 16
        for off, midi, ln in melody[bar]:
            f = note_freq(midi)
            add_tone(buf, (bs + off) * step_sec, f, f, ln * step_sec * 0.94, "sawtooth", 0.11, 0.25, 5.2, 0.01)
            add_tone(buf, (bs + off) * step_sec, f * 1.003, f * 1.003, ln * step_sec * 0.94, "pulse25", 0.09, 0.25)
        # Driving 16th-note OutRun synth bassline!
        for s in range(16):
            bm = root - 12 + (12 if s % 4 == 2 else 0)
            add_tone(buf, (bs + s) * step_sec, note_freq(bm), note_freq(bm), step_sec * 0.92, "sawtooth", 0.125, 0.18)
            if s % 2 == 0:
                am = root + triad[(s // 2) % 3] + 12
                add_tone(buf, (bs + s) * step_sec, note_freq(am), note_freq(am), step_sec * 1.4, "pulse12", 0.042, 0.18)
        for s in range(16):
            t = (bs + s) * step_sec
            if s in (0, 4, 8, 12): add_tone(buf, t, 145, 38, 0.08, "triangle", 0.24, 0.01)
            if s in (4, 12): add_tone(buf, t, 310, 120, 0.11, "noise", 0.14, 0.01)
            elif s % 2 == 1: add_tone(buf, t, 900, 600, 0.026, "noise", 0.04, 0.01)

    wav_tmp = AUDIO_DIR / "bgm_synth.wav"
    ogg_out = AUDIO_DIR / "bgm_synth.ogg"
    write_wav(wav_tmp, buf, gain=1.05)
    res = subprocess.run(["ffmpeg", "-y", "-i", str(wav_tmp), "-c:a", "libvorbis", "-q:a", "4", str(ogg_out)], capture_output=True, text=True)
    if res.returncode == 0 and ogg_out.is_file():
        wav_tmp.unlink()
        print(f"Generated 8-bit soundtrack {ogg_out} ({ogg_out.stat().st_size:,} bytes, {dur:.2f}s seamless loop)")


if __name__ == "__main__":
    generate_sfx_pack()
    generate_bgm()
    generate_bgm_platformer()
    generate_bgm_arcade()
    generate_bgm_synth()
