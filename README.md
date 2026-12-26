> **Development has moved.** [Open the maintained project](https://github.com/duyuuu2159/duyu-offline/tree/main/apps/tracklens). This repository preserves the original versions and history.

# TrackLens

[简体中文](README.zh-CN.md) · [File formats & editing model](docs/model.md) · [Mobile](docs/mobile.png) · [Export panel](docs/export.png)

**Split a WAV at exact source frames, without uploading or re-encoding it.** Audition a pause, name a section and keep the decisions in a small JSON file. Reopen the same audio to refine the cut, or render it again from the command line.

![TrackLens showing Night Market, an orange five-second selection, three segments, and two quiet-gap suggestions](docs/desktop-en.png)

**Language links.** Open `tracklens.html?lang=zh-CN` or append `?lang=en` to the editor URL to choose the initial UI language. Without a recognised value the usual default applies. The language switch stays available.

## Try it in a minute

Open [index.html](index.html) **from an extracted source folder** in a recent browser. Keep the `src` folder beside it. The standalone `tracklens.html` release needs nothing beside it. No server, npm install, account or network is required for either version. Press **EN** at the top to switch languages.

1. Press **Play**. The built-in *Night Market* demo opens with seconds 5–10 selected. Select **Export → Selection** to download exactly those 120,000 stereo frames.
2. Select **2 proposed**. Play across a gap, then use **+** on that row to accept just one cut. Undo it and choose **Add 2 cuts** to divide the three original sections into five.
3. Edit a label. Drag a numbered flag, or enter `#239999` in a segment's **Start** field. Click a segment number to select it; use its play or download button for that segment alone.
4. Choose **Export → All segments**. The ZIP holds `track-001.wav` and subsequent tracks, [tracks.csv](examples/tracks.csv) and [markers.tracklens.json](examples/markers.tracklens.json). There is no cut-out silence or crossfade between tracks.

**No autosave.** Use **Save marks** before leaving. Keep the original WAV. To resume, open that audio first, then **Load marks**. The JSON contains no recording. The demo is synthesized locally from an [original score](src/demo.js); download it via **Export → Full audio**.

## Edit your own recording

Drop one WAV onto the page or use **Open WAV**. Click to seek and drag in either direction to select. Zoom to a range, drag the overview to pan, and click the zoom factor to return to the whole recording. Click the playhead time or range to enter `1:02.500`, `62.5` seconds or a zero-based frame number. Selection ends are **exclusive**: `#10` to `#11` contains one frame.

| Shortcut | Action |
| --- | --- |
| Space / M / Esc | Play or pause / split at playhead / clear selection |
| ← or → with waveform focused | Seek 0.1 s. Hold Shift for 1 s, Alt for one frame |
| Home / End with waveform focused | Jump to beginning / end |
| + / − | Zoom in / out |
| Ctrl or ⌘ + S | Download marker JSON |
| Ctrl or ⌘ + Z / Shift + Z | Undo / redo marker edits (64 steps) |

Shortcuts are intended for the waveform. Input fields retain normal text editing, and Space activates a focused button. Press Enter to commit a field or Escape to cancel.

### What gets preserved?

- **Input:** classic RIFF/WAVE up to 256 MiB; mono or stereo, 8–96 kHz, integer PCM 8/16/24/32-bit or finite IEEE Float32. No MP3, RF64, compressed or extensible WAV. Allow extra memory for analysis and downloads.
- **Output:** the WAV header is rebuilt, metadata is discarded, and the original interleaved audio bytes are copied. Even **Full audio** is not a file backup. Preview may be resampled or clipped by the playback path. Export is not.
- **Quiet gaps:** the louder channel's RMS over about 20 ms decides whether a window is quiet. Leading, trailing and already marked gaps are skipped. The threshold is not a speech classifier; audition proposals before applying them. Up to 256 segments.
- **Interchange:** CSV includes exact start and end frames. [CUE](examples/tracks.cue) points at the original filename and rounds down to 1/75 s. It is unavailable for colliding positions, starts at or beyond 100 minutes, unsupported names or more than 99 tracks.

## CLI and development

Node.js 20+; no runtime packages. From the source folder:

```sh
# Generate a new example directory, then inspect without writing anything.
node tools/example.cjs night-market
node tools/render.cjs "night-market/Night Market.wav"

# Render the three saved segments, or accept automatic cuts into another file.
node tools/render.cjs "night-market/Night Market.wav" --markers night-market/markers.tracklens.json --zip edited.zip
node tools/render.cjs "night-market/Night Market.wav" --auto -36 0.50 --zip automatic.zip

npm test
npm run portable
```

The CLI emits a JSON report. Run `node tools/render.cjs --help-zh` for Chinese help (`--help` is English). With no markers, the demo reports 600,000 frames, four proposals and one uncut segment. `--auto DB MIN_SECONDS` adds proposals to existing cuts; without it, nothing is accepted automatically. `--zip` writes a **new** file only. Exit 0 means success, 2 means invalid input, options or an I/O failure. After installing the local npm archive, its `tracklens` executable accepts the same arguments.

`npm run portable` creates `tracklens.html` once. To build to a different unused path run `node tools/inline.cjs preview.html`. The Node API exposes the same engine used by the browser:

```js
const fs = require("node:fs");
const T = require("./src/wave.js");
const audio = T.parse(fs.readFileSync("night-market/Night Market.wav"));
const index = T.analyze(audio);
const cuts = T.gaps(audio, index, -36, 0.5);
console.log(cuts.map(cut => cut.frame));
fs.writeFileSync("first.wav", T.wav(audio, 0, cuts[0].frame), {flag: "wx"});
```

## Reproduce the checks

`npm test` exercises the parser, exact audio reassembly, time rounding, editing history, ZIP layout, CLI and portable build. The optional integration checks require `playwright-core`, an installed Chromium-family browser and Python 3.10+ for the independent export reader. Example in PowerShell, after building the portable file:

```powershell
npm install --no-save --package-lock=false playwright-core@1.66.1
$env:BROWSER_EXE = "C:\path\to\browser.exe"
$env:STUDIO_PATH = (Resolve-Path .\tracklens.html).Path
npm run test:browser
python tests/inspect_exports.py dist/qa
npm run test:stress
```

The browser test runs offline, meters real Web Audio nodes, downloads exports, simulates touch and checks both languages at 24 viewport widths. The separate stress test generates a temporary 114-minute fixture with 113 interior gaps and loads 256 segments. Set `QA_OUT` to redirect screenshots and downloads; pass that directory to the Python script as well. These are browser automation checks, not a physical-device compatibility claim.

Contributions are welcome. Include a small synthetic regression fixture instead of personal recordings, and run `npm test`. Code, score and example data: [MIT](LICENSE).
