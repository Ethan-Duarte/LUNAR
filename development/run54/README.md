# LUNAR Run 54 • Globe and north pole verification

Tested 18 December 2026 in the extracted [public kit](../../PUBLIC_LOLA.md) on Linux, Chromium 158.0.8127 with SwiftShader WebGL 2. The numbers below come from the browser and packed products. They establish software behavior under these conditions. They do not estimate hardware frame rate, certify the terrain against independent field data or change a horizon calculation.

## Coverage and navigation

* [Frame audit](views.json) records pose and 25 bins per frame from a separate offscreen draw of the terrain shader with level IDs. The wide and panned views each returned 1,236,172 of 1,236,172 pixels at the requested 256 px/degree level, including all four corners. This is the 1484 × 833 terrain viewport between the control bars. The north transition, north axis, slope, longitude wrap and portrait cases had no missing pixels. We also inspected the rendered views. A level ID measures which grid supplied the surface. Local lighting, perspective, sampling distance and true data resolution can still vary.
* [Streaming](stream.json) and [recovery](recovery.json) cover a forced delay on six requests. The 800 × 429 viewport showed the shared 16 px/degree overview while waiting and switched to 256 together. Invalid compressed north data triggered fallback. After restoring the response and switching the cache setting, the 3072-side polar grid loaded again. A Chromium touch pinch changed clearance from 23.992 to 16.477 km while retaining the lunar center.
* [Input](gestures.json) and [clearance](clearance.json) record real mouse drags and injected wheel events. A 64 CSS pixel drag at 15° N, 180° E moved 47.344, 4.522 and 0.260 km along the surface at reference altitudes 480, 48 and 5 km. Each arc maps back to 64 pixels under the central tangent approximation. Both buttons rotate around the origin. A wheel event interrupted the return flight from South pole. The target returned to (0,0,0) and the pointing error was below 1e-10.
* After 110 inward wheel events per position the globe eye stayed 750 m above the local sampled elevation at five locations including both poles, a depression and a high point. The allowed reference altitude was negative over the depression. The South pole local camera stopped at 25 m in a separate 270-event test. These are navigation limits on the displayed terrain. They have no bearing on scientific observer height.

## North pole

The renderer uses a Cartesian stereographic grid near the axis. [Source metadata and hashes](../../frontend/public/data/globe/north.json) identify the [NASA PDS label](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/polar/img/ldem_75n_120m.lbl). The patch transitions radially from 146 to 178 km in projected coordinates. The broad photographic albedo fades to a neutral surface at high latitude to avoid pinching. Terrain relief and sunlight are still evaluated. This only changes the viewer.

[Orientation check](north_check.py) verified all 9,437,184 values in the 120 m crop against the raw raster and checked every sample of the four lower levels against block means. Across 576 common locations the median absolute terrain difference from LDEM_256 was 1.35 m and the 95th percentile was 7.27 m. Swapping the axes gave a median difference of 407.39 m. Both grids derive from LOLA, so the differences check registration and resampling. Absolute elevation accuracy requires independent evidence.

[Spoke diagnostic](spokes.json) uses input0 for a Run 53 comparison build and input1 for the new north renderer. Both used 932 × 650, analysis hidden, medium detail, Slope, Globe at 90° N and 22 km reference altitude, fixed clock 2026-12-18T09:58Z. Over radii 10–90 px about the axis the ratio of tangential to radial RMS color gradients fell from 1.177 to 1.001. Inspect all four annuli. A ratio near one provides a visual check for directional streaking. The diagnostic leaves elevations unchanged. The separate release checks in views.json use May 30 and include sunlight and slope views of the pole.

## Repeat the checks

Use Python 3 with NumPy, Pillow for the optional screenshot statistic and Playwright with Chromium. Run the following from this directory, replacing PREPARED_SITE with the new public-site directory. Run the kit preview first. Pass --browser with an installed Chromium executable if needed. Each browser test creates its own output directory. The last launches an isolated loopback server and alters test responses in memory.

~~~text
python browser.py http://127.0.0.1:8854 qa-views
python browser.py http://127.0.0.1:8854 qa-input --gestures
python stream.py PREPARED_SITE qa-network
python north_check.py PREPARED_SITE
~~~

Append the original ldem_75n_120m.img path to the last command for the exact crop test. For a paired slope capture use the settings above, load with ?tileAudit=1 and set lunarOrbit([90,0,22]) in a build with camera instrumentation. Wait for the ready state. Compare uncropped 932 × 650 browser captures using python spokes.py before.png after.png. The test-only instrumentation in the older build is not required to run the release tests.

## Build and installation checks

Node 24.24 and Python 3.12. Run from the source root.

~~~sh
npm test --prefix frontend -- --testTimeout=45000
npm run lint --prefix frontend
VITE_LUNAR_STATIC=true VITE_LUNAR_TERRAIN=self npm run build --prefix frontend
python -B -m unittest discover -s tools/lola_tiles
python -B run_atlas.py --self-test
~~~

499 frontend and 19 Python tile tests passed, 11 and 2 skipped respectively. Atlas self-test passed. Lint exited successfully with 102 warnings. The production build reported a chunk-size warning. The verified upgrade from an existing Run 53 site and the upgrade with only the native pack available produced identical sites of 18,634 files and 4,424,626,098 bytes. The local HTTP check passed. Windows batch execution, a physical touch screen, discrete GPU performance and a public deployment were outside this run.
