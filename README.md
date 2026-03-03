# Stitch Out

A browser-based embroidery file analyzer and quality checker. Drop in a machine embroidery file and get an instant quality score, issue detection, and an animated stitch-by-stitch preview.

**Live site:** [stitchout.vincentvidaurri.com](https://stitchout.vincentvidaurri.com)

---

## Features

### Quality Analysis
- **Quality score** (0–100) with severity-graded issue detection
- **Stitch length analysis** — flags stitches under 0.5mm or over 7mm
- **Density heatmap** — identifies dangerous stacking zones (>5 stitches/mm²)
- **Stacking detection** — catches overlapping fill regions that create overly stiff embroidery
- **Pathing efficiency** — measures productive stitch distance vs. travel distance
- **Color sequencing** — detects ping-pong patterns, short blocks, and unnecessary thread changes
- **Actionable solutions** paired with every issue

### Preview
- **Normal view** — faithful render using the design's original thread colors
- **Sequence view** — stitches colored by sew order to trace the embroidery path
- **Problems view** — overlays density, stitch length, and stacking issues with toggle controls
- **Visualize mode** — animates the design being sewn stitch by stitch with playback controls

### Visualizer Controls
- Play / Pause / Stop
- Speed selector (0.5×, 1×, 2×, 5×, 10×)
- Scrubber with color-section markers
- Background color picker
- Canvas size presets (Square 1080×1080, Vertical 1080×1920, Landscape 1280×720)

### Export
- **GIF** — animated, works everywhere; exported at half resolution
- **WebM** — fast, small files, high quality; best for Android and web
- **MP4** — universal; native in Chrome/Edge 114+, falls back to WebM

### Thread Picker
- Searchable thread library: Brothread, Isacord, Madeira, Sulky
- Sort by number or by color family
- Custom hex color input

---

## Supported Formats

| Format | Extension | Notes |
|--------|-----------|-------|
| Brother EXP | `.exp` | Uses trim-based repositioning, no jump commands |
| Brother PES | `.pes` | PEC section parsed; includes thread color palette |
| Tajima DST | `.dst` | Trim inferred from 3+ consecutive jumps |
| Janome JEF | `.jef` | Explicit trim command `0x80 0x02` |
| Pfaff VP3 | `.vp3` | Hierarchical color blocks; 0.01mm unit precision |

---

## Project Structure

```
StitchOut/
├── index.html              # App entry point
├── css/
│   └── styles.css
├── js/
│   ├── main.js             # App bootstrap, event wiring, UI updates
│   ├── analyzer.js         # Quality scoring and issue detection
│   ├── renderer.js         # Canvas rendering (normal, sequence, problems views)
│   ├── visualizer.js       # Stitch-by-stitch animation engine
│   ├── export.js           # GIF / WebM / MP4 export
│   ├── threadPicker.js     # Thread color picker modal
│   ├── threadLibrary.js    # Thread color data (Brothread, Isacord, Madeira, Sulky)
│   ├── stitchUtils.js      # Shared stitch utilities and color grouping
│   ├── analytics.js        # Umami analytics wrapper
│   ├── pesParser.js        # PES/PEC format parser
│   ├── expParser.js        # EXP format parser
│   ├── dstParser.js        # DST format parser
│   ├── jefParser.js        # JEF format parser
│   └── vp3Parser.js        # VP3 format parser
├── assets/
│   └── logo.svg
└── tests/
    ├── expParser.test.js
    ├── pesParser.test.js
    ├── dstParser.test.js
    ├── jefParser.test.js
    ├── vp3Parser.test.js
    └── fixtures/           # Binary test files
```

---

## Technical Stack

- **Pure HTML/CSS/JS** — no build step, no framework
- **ES6 modules** — native browser imports
- **Canvas API** — all rendering and visualization
- **GIF.js** — client-side GIF encoding
- **MediaRecorder API** — WebM/MP4 video export
- **FormSubmit** — feedback form submissions
- **Umami** — privacy-friendly analytics

---

## Running Locally

No build step required. Serve the project root with any static file server:

```bash
# Using Node's built-in http server (Node 18+)
npx serve .

# Or Python
python -m http.server 8000
```

Then open `http://localhost:8000` (or `http://localhost:3000` for serve).

> Opening `index.html` directly as a `file://` URL will not work — ES6 modules require an HTTP server due to CORS restrictions.

---

## Running Tests

Tests use Node's built-in test runner (Node 18+). No dependencies to install.

```bash
npm test
```

Each parser has a dedicated test file validated against binary fixture files in `tests/fixtures/`.

---

## Deployment

This is a static site with no build step. It deploys directly from the repository root.

### Netlify (recommended)

| Setting           | Value               |
|-------------------|---------------------|
| Branch            | `master`            |
| Build command     | *(leave empty)*     |
| Publish directory | `.`                 |

Push to `master` to trigger an automatic deploy.

### Other hosts

Any static host works (GitHub Pages, Cloudflare Pages, Vercel, S3, etc.). Point the publish directory at the repo root and ensure `index.html` is served as the entry point.

---

## Analytics

The site uses [Umami](https://umami.is) for privacy-friendly, cookieless analytics. The website ID is configured in the Umami script tag in `index.html`.

Tracked events: file uploads, view mode switches, visualizer interactions, export usage, feedback submissions.

---

## Built by

[Vincent Vidaurri](https://www.vincentvidaurri.com)
