"""Independent browser-output check. Requires Python 3.10+ and no packages."""
from __future__ import annotations

import csv
import io
import json
import sys
import wave
import zipfile
import zlib
from pathlib import Path

def read_wav(file):
    with wave.open(file, "rb") as src:
        spec = src.getnchannels(), src.getsampwidth(), src.getframerate()
        frames = src.getnframes()
        data = src.readframes(frames)
        assert len(data) == frames * spec[0] * spec[1]
        return spec, frames, data

def verify(folder: Path, source: str, archive: str, lengths: list[int]) -> None:
    spec, frames, payload = read_wav(str(folder / source))
    assert frames == sum(lengths)
    with zipfile.ZipFile(folder / archive) as z:
        names = [f"track-{n:03}.wav" for n in range(1, len(lengths)+1)]
        assert z.namelist() == names + ["tracks.csv", "markers.tracklens.json"]
        assert z.testzip() is None
        tracks = json.loads(z.read("markers.tracklens.json"))
        checksum = f"{zlib.crc32(payload):08x}"
        assert tracks["audio"] == f"1/{spec[0]}/{8*spec[1]}/{spec[2]}/{frames}/{checksum}"
        sheet = list(csv.DictReader(io.StringIO(z.read("tracks.csv").decode("utf-8-sig"))))
        assert len(sheet) == len(lengths) == len(tracks["tracks"])
        start, parts = 0, []
        for i, name in enumerate(names):
            spec2, count, audio = read_wav(io.BytesIO(z.read(name)))
            assert spec2 == spec and count == lengths[i]
            assert int(sheet[i]["start_frame"]) == tracks["tracks"][i]["frame"] == start
            assert int(sheet[i]["duration_frames"]) == count
            start += count
            assert int(sheet[i]["end_frame"]) == start
            parts.append(audio)
        assert b"".join(parts) == payload
        if archive == "tracklens.zip":
            for name in ("tracks.csv", "markers.tracklens.json", "track-002.wav"):
                assert z.read(name) == (folder / name).read_bytes()
    print(f"{archive}: {spec[1]*8}-bit / {spec[0]}ch / {frames} frames. ZIP CRC, labels and audio bytes agree.")

def main(folder: Path) -> None:
    verify(folder, "Night Market.wav", "tracklens.zip", [240000, 240000, 120000])
    verify(folder, "input24.wav", "split24.zip", [4001, 4014])
    spec, _, pcm = read_wav(str(folder / "Night Market.wav"))
    stride = spec[0] * spec[1]
    for name, a, b in [("selection.wav", 120000, 240000), ("single-frame.wav", 10, 11)]:
        other, n, data = read_wav(str(folder / name))
        assert spec == other and n == b-a and pcm[a*stride:b*stride] == data
    cue = (folder / "tracks.cue").read_text(encoding="utf-8")
    assert cue.startswith('FILE "Night Market.wav" WAVE')
    assert [line.split()[-1] for line in cue.splitlines() if "INDEX 01" in line] == [
        "00:00:00", "00:10:00", "00:20:00"
    ]
    print("Selected 5 s and 1 frame match the original. CUE names and offsets agree.")

if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run without -O to enable assertions")
    main(Path(sys.argv[1] if len(sys.argv)>1 else "dist/qa"))
