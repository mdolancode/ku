"""Generates tiny real audio files (one per supported format) for tests.

WAV is synthesized with the stdlib. AIFF/FLAC/M4A are converted from that WAV
with macOS ``afconvert``. MP3 is assembled from valid silent MPEG-1 Layer III
frames, which mutagen and browsers both accept. Formats whose encoder is
missing are simply omitted so tests can skip them.
"""

from __future__ import annotations

import math
import shutil
import struct
import subprocess
import wave
from pathlib import Path

SAMPLE_RATE = 44100
SECONDS = 2


def write_wav(path: Path, seconds: int = SECONDS) -> None:
    frames = bytearray()
    for i in range(SAMPLE_RATE * seconds):
        sample = int(9000 * math.sin(2 * math.pi * 220 * i / SAMPLE_RATE))
        frames += struct.pack("<h", sample)
    with wave.open(str(path), "wb") as handle:
        handle.setnchannels(1)
        handle.setsampwidth(2)
        handle.setframerate(SAMPLE_RATE)
        handle.writeframes(bytes(frames))


def write_mp3(path: Path, seconds: int = SECONDS) -> None:
    # MPEG-1 Layer III, 128 kbps, 44.1 kHz, no CRC, stereo: 417-byte frames, 1152 samples each.
    header = bytes([0xFF, 0xFB, 0x90, 0x00])
    frame = header + bytes(417 - len(header))
    count = int(seconds * SAMPLE_RATE / 1152) + 1
    path.write_bytes(frame * count)


def afconvert(source: Path, target: Path, file_format: str, data_format: str) -> bool:
    if shutil.which("afconvert") is None:
        return False
    result = subprocess.run(
        ["afconvert", "-f", file_format, "-d", data_format, str(source), str(target)],
        capture_output=True,
    )
    return result.returncode == 0 and target.exists()


def build_all(folder: Path) -> dict[str, Path]:
    """Create one clean (untagged) file per format inside ``folder``."""
    folder.mkdir(parents=True, exist_ok=True)
    made: dict[str, Path] = {}

    wav = folder / "tone.wav"
    write_wav(wav)
    made[".wav"] = wav

    mp3 = folder / "tone.mp3"
    write_mp3(mp3)
    made[".mp3"] = mp3

    for ext, file_format, data_format in (
        (".aiff", "AIFF", "BEI16"),
        (".flac", "flac", "flac"),
        (".m4a", "m4af", "aac"),
    ):
        target = folder / f"tone{ext}"
        if afconvert(wav, target, file_format, data_format):
            made[ext] = target
    return made
