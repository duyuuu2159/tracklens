# TrackLens editing model

[English guide](../README.md) · [中文指南](../README.zh-CN.md) · [Engine](../src/wave.js)

## What is one frame?

A frame is **all channels at one instant**. A stereo 24-bit file uses six bytes per frame. A cut at frame 10 starts with byte offset 60 of the audio payload, not offset 60 of the RIFF file. The frame rate is the sample rate; fractional seconds are not stored in edit history.

A segment consists of one start and a label. For a recording of `N` frames, the first start is zero, starts must increase strictly, and the final start must be less than `N`. Segment `i` is the half-open interval `[start[i], start[i+1])`, or `[start[i], N)` for the last segment. A marker cannot cross its neighbors. Removing it merges the audio into the previous segment and discards the removed label. Import and bulk proposals count as one undoable edit each. Undo/redo does not store audio, cursor position or zoom.

`#123` is an exact frame boundary. Decimal seconds and `minutes:ss.fraction` accept up to nine fractional decimal places. TrackLens separates the whole seconds from the integer nanoseconds before converting to the nearest frame, rounding half-frame ties forward. The clock rounds for **display only** to the nearest millisecond. Very short segments can therefore look like zero-duration entries. Inspect the exact frame offsets or the CSV rather than copying the displayed clock.

## Input and export

`parse` accepts a Buffer/Uint8Array or ArrayBuffer. It requires a complete little-endian RIFF/WAVE file (up to 256 MiB, at most 65,536 chunks), one `fmt ` chunk and one nonempty, frame-aligned `data` chunk. Accepted format payload sizes are 16 bytes or 18 with an empty extension. Sample rate, block alignment and byte rate must agree. Encoding 1 covers unsigned PCM8 and signed PCM16/24/32. Encoding 3 is IEEE float32. Analysis rejects NaN and infinities. One or two channels, 8,000–96,000 Hz. Odd chunks are padded to even addresses; a missing final pad on a terminal odd `data` chunk is tolerated when the declared RIFF size matches the file.

The caller should keep parsed source bytes immutable. `splitParts(w, a, b)` returns a fresh header, a **view** of the original interleaved audio bytes between `a * stride` and `b * stride`, and a single zero pad byte if necessary. `wav` concatenates those parts. Integer WAVs get a 44-byte header; float WAVs get a 58-byte header with a `fact` sample count. Metadata, cue chunks, loop points, artwork and source padding do not carry over. Joining only the split files' data payloads in order reconstructs the source's data payload exactly. Joining entire WAV files does not.

There is no resampling, gain adjustment, dither, fade, silence removal or zero-crossing snap during export. A cut inside a loud transient may click. Place it in a quiet area and audition both sides. Playback converts short blocks to Float32, clamps values to [−1, 1], and sends them to Web Audio, which may resample to the device rate. Playback is not a bit-exact reference.

## How proposals work

1. Read normalized PCM values (divisor `2^(bits−1)`, unsigned 8-bit is centered at 128), or the original finite floats. Index each channel's largest absolute sample over blocks of 128 frames, then repeatedly reduce adjacent pairs by maximum.
2. At overview zoom, render all peak blocks intersecting each horizontal bin, so an impulse is not skipped. Block overlap can widen a peak slightly. At close zoom, use source frames. The mirrored shape depicts peak magnitude, not sample polarity or true-peak level.
3. For each non-overlapping window of `round(rate × 0.020)` frames, calculate `sqrt(sum(x²) / count)` separately per channel. A partial final window uses its actual count. Take the larger RMS, not the stereo average. A hard-panned speaker can therefore prevent a false gap.
4. A window is quiet when the result is at or below `10^(dB / 20)`. Merge consecutive quiet windows. Require a run of at least the requested duration, with louder material on **both** sides. Ignore runs containing an existing marker, including either edge. Propose `floor((start + end) / 2)`.
5. The default is −36 dB and 0.50 seconds. The browser offers −72…−12 dB and 0.10…2.00 s. CLI/API limits are −96…0 dB and (0, 60] s. `--auto` rejects more than 256 total segments instead of silently truncating. CLI JSON includes the count and the first 100 proposals.

Long background noise may mask pauses. Soft musical tails can be marked even if audible. This detector is deterministic, not speech recognition or a calibrated loudness meter. Only adopted cuts enter the exported session.

## Interchange

**[Marker JSON](../examples/markers.tracklens.json)** is a UTF-8 object with exactly three fields:

```json
{
  "format": "tracklens/1",
  "audio": "1/2/16/24000/600000/18459794",
  "tracks": [
    {"frame": 0, "label": "Lanterns"},
    {"frame": 240000, "label": "Passing feet"},
    {"frame": 480000, "label": "Last bus"}
  ]
}
```

The `audio` string lists code/channels/bits/rate/frames/CRC32. The checksum covers the data payload only. The same audio with a new filename or metadata still matches. CRC32 catches accidental mismatches; it is **not** authentication or tamper resistance. Do not rely on it for trust decisions. Marker files are limited to 256 KiB. Each of the 1–256 entries has exactly `frame` and `label`. Labels are limited to 80 UTF-16 code units; C0 controls, DEL and unpaired surrogates are rejected. Blank labels have a display fallback such as `Track 01`. The original label is kept in JSON.

**[CSV](../examples/tracks.csv)** uses UTF-8 with BOM, CRLF records, exact integer frame offsets and seconds with nine fractional places. Numbers are unquoted; labels are quoted with interior quotes doubled. Formula-like labels beginning with `=`, `+`, `-`, `@` or their full-width forms after optional whitespace receive a leading apostrophe in CSV. Treat untrusted CSV as text when importing to a spreadsheet. Use JSON for lossless label editing.

**[CUE](../examples/tracks.cue)** references a single original WAV by leaf filename. It uses `floor(frame × 75 / rate)`, so positions may be early by less than 1/75 s. It is not a frame-accurate backup. Starts must map to distinct sectors strictly before 100 minutes, with at most 99 tracks. Filenames cannot contain quotes, slashes, backslashes, C0 controls or DEL. In titles, double quotes become single quotes. A player may impose additional encoding or sample-rate restrictions.

**ZIP** uses uncompressed method 0 with stable file order, names and a fixed timestamp. Files are `track-001.wav` through `track-NNN.wav`, followed by `tracks.csv` and `markers.tracklens.json`. Labels do not become paths. CUE and a full-length WAV are separate export options.

## Local operation and resource limits

The interface makes no network requests and uses no persistent browser storage. The files you select, the in-memory waveform index, marker history and any unsaved changes belong to that open page. An initiated download is not proof that the browser saved it; check the destination before closing the page. Audio, filenames in CUE, and labels inside exported files may still contain private information.

The entire WAV is held in memory. Loading a new file can briefly retain the previous recording too. Building a ZIP creates additional buffers; a 256 MiB input cap is not a 256 MiB process-memory guarantee. If a browser cannot fit the recording and export, close other projects or run the CLI. Keep original files and sufficient free disk space. The CLI creates a new ZIP exclusively and never updates an existing file; a failed write can leave an incomplete destination.
