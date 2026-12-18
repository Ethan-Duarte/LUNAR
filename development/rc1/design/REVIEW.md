# Field Atlas interface review

The existing layout stays in place. The Moon occupies the main view, its active
site stays in the side panel, and time spans the bottom of the window. A
graphite surface gives the Moon the highest contrast. Blue marks active controls
and Earth, lavender marks sunlight, mint marks generation and rose marks a
warning. The labels and solid or dashed traces remain important when the colors
are difficult to distinguish. The new app and tab mark use two ridgelines cut
into a disc.

The first visual pass compared the inherited gold interface with the cooler
viewer. The Chromium screenshots revealed a missing arrow glyph, orange emoji
playback, cramped mobile controls and small captions crossing bright terrain.
Local glyphs, drawn playback controls, a wrapped UTC footer and a dark backing
under scene captions address those issues. Programmatic scrolling to the
skyline originally pushed the header out of frame. The root now stays fixed
while the panel contents scroll independently.

## Type and assets

All six WOFF2 files (162,316 bytes in total) are unmodified copies. Paths in
`frontend/src/lunar/v1.css` resolve locally. The four OFL license files live
alongside the fonts in `frontend/src/fonts/`. Distribution requires retaining
the applicable font notices. The interface has no network font dependencies.

| Typeface | Source package | Role |
| --- | --- | --- |
| Barlow | [Fontsource 5.3.1](https://www.npmjs.com/package/@fontsource/barlow/v/5.3.1) | Body and controls, 400, 500, 600 |
| Barlow Semi Condensed | [Fontsource 5.3.1](https://www.npmjs.com/package/@fontsource/barlow-semi-condensed/v/5.3.1) | Titles and wordmark, 600 |
| IBM Plex Mono | [Fontsource 5.3.2](https://www.npmjs.com/package/@fontsource/ibm-plex-mono/v/5.3.2) | Dates, coordinates, numerical readings, 400 |
| Noto Sans Symbols | [Fontsource 5.3.1](https://www.npmjs.com/package/@fontsource/noto-sans-symbols/v/5.3.1) | Arrow glyphs only, 400 |

## Verification

A development build ran in Chromium 158.0.8127.0 on Linux. Visually reviewed
the initial terrain with SwiftShader and compared the old and new controls.
A later WebGL capture after selecting a site timed out, and another headless
renderer crashed. The reproducible layout checks below disable WebGL and run
the real observation calculation. They establish control layout and targeting.
They do not validate hardware rendering, scientific accuracy, or other browsers.
The initial development server had no Python service, so the early online
workspace check logged a failed API health request. The offline package is tested
separately.

From the source root, with Vite running in frontend on port 5173 and Python
Playwright plus Chromium installed, use

```sh
python development/rc1/design/check_layout.py http://127.0.0.1:5173
```

The script also accepts a path to an extracted HTML file. The optional
`--chromium` argument selects an existing browser binary. The recorded run
used the local development server on port 5174. See `layout-check.txt` for
the nine sizes, from 320 × 660 to 1600 × 900. All passed. The test chooses
Connecting Ridge, compares the initial height with 100 m, scrolls to the
horizon inspector, checks the header and footer bounds, checks horizontal
overflow, exercises Tracks, checks control hit targets and opens the scrub
calendar over the drawer.

Additional UI checks from `frontend/` ran under Vitest 5.1.0. All 26 cases
passed across the four files.

```sh
npx vitest run --maxWorkers=1 src/lunar/BasePlanner.ui.test.tsx src/lunar/GenerationChart.ui.test.tsx src/lunar/SkylineInspector.ui.test.tsx src/lunar/navigation.ui.test.tsx
```
