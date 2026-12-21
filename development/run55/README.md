# Run 55 · Sea of Tranquility and terrain reuse

The [viewer guide](../../PUBLIC_LOLA.md) covers local installation. Use **Globe → Sunlight now**, hide analysis, and look near 8.5° N, 31.4° E on 30 May 2026 at 18:00 UTC. Zoom until **R55 · Full view · LOLA 256 px/° · WAC 100 m** appears. The viewer follows the camera without a site marker.

## Where the repeat work came from

Run 54 already reused downloaded elevation data on short drags. It still repacked and sent all 12 visible layers to WebGL and replaced the surface geometry on every settled move in this test. Run 55 keeps bounded slots, updates changed layers, and reuses up to three compatible terrain meshes while their page assignments remain valid. Lighting and the camera continue updating. Eviction, growth, a new area or a change in quality may require fresh uploads. The cache belongs to the tab.

[Run 54](before.json) and [Run 55](after.json) used the same Chromium, SwiftShader WebGL2, medium detail, normal cache, 854 × 612 window, 854 × 502 canvas, fixed clock, initial location above, and 58 km altitude relative to the reference sphere. Both benchmarks exclude initial loading from the movement totals. Three 12 px drags are followed by jumps to 33.35° E, 36.28° E and back to 31.4° E.

| After warmup | Run 54 | Run 55 |
| --- | ---: | ---: |
| Terrain layer uploads, first three drags | 36 | 0 |
| Terrain layer uploads, two larger moves | 24 | 6 |
| Terrain layer uploads, return | 12 | 0 |
| Requests ending in .bin or .webp, six moves | 6 | 6 |
| New terrain worker view jobs | 6 | 2 |
| Large buffer uploads, bytes | 51,681,696 | 17,226,588 |

The test counts WebGL2 texSubImage3D layers by width and bufferData payloads over 250,000 bytes. Small lookup-table updates and draw calls are outside these figures. The 91.7% decrease in terrain layer transfers applies to this path. It does not predict a frame rate. On the first view the new layer used nine WebP tiles totaling 826,034 bytes plus an index. During this particular trace there were no new image transfers. The first and return PNGs from Run 55 had identical SHA-256 digests of `8c0e86ba536e6dfd8fffbe3cd895270a1f1d51d5c57838b388f77a094c9e9b3a`.

The extra shader pass in `?tileAudit=1` checks actual image slot availability across rendered terrain. All 428,708 canvas pixels hit loaded image pages in each of the seven Mare views. This check measures address coverage. Pixels at zero DN, latitude transitions or reduced layer strength can still blend toward the base. The normal shader paths were also inspected visually. At fixed camera and time, the large crater and smaller bright features became distinct with the new layer.

## Image evidence and limitations

The original [NASA SVS](https://science.nasa.gov/svs/cgi-moon-kit/) color image samples about 2.67 km per equatorial pixel. The [LROC WAC product covering this location](https://data.lroc.im-ldi.com/lroc/view_rdr_product/WAC_EMP_643NM_E300N0450_304P) provides 643 nm information on a 304 px/° grid, about 100 m/pixel at the equator. LOLA at 256 px/° has about 118 m grid spacing there. These describe sampling, not independently resolved feature sizes. See the [product description](https://data.lroc.im-ldi.com/lroc/view_rdr/WAC_EMP) and [pinned inputs](../../tools/lola_tiles/wac_sources.json).

Use the browse product for local brightness and the 4K map for color. A display stretch, lossy compression, residual illumination and the 57°–60° fades limit interpretation. The high-resolution layer applies to close sunlight views. The polar displays, scientific elevation, Sun and Earth visibility, and planner calculations are independent. The eight source rasters cover the belt from 60° S to 60° N. The 1,200 tiles each cover 6° × 6°, with 1,824 interior pixels per side plus a 16 px border. The WebP files total 256,604,406 bytes. The index adds 91,236 bytes.

- [Conversion check](photometry.json). Six by six sampled cell centers per tile including edges, 43,200 in total. Mean absolute deviation from source 1.77 and 95th percentile 5 on an 8-bit scale. Flipping rows within the source quadrants as a negative control gave 39.66 mean absolute deviation. The Mare tile had 1.19 mean absolute deviation. These checks cover indexing and compression. They do not test absolute geolocation or radiometry.
- [Overlap check](edges.json). Compared matching strips at all 1,200 horizontal and 1,140 vertical joins including the 0° seam and equator. Mean absolute differences were 1.24 and 1.27 digital levels respectively. The largest pair mean was 2.33. Lossy encodings differ slightly.
- [Image recovery](images.json). A truncated tile 485 left the base color with full terrain. Switching the cache setting after restoring the file recovered the texture without a reload. Turning slope on and off retained image slots. Crossing both longitude zero and the equator and moving through 89.97°, 178° and 275° E exercised eviction. At most 20 images were resident in Large cache. The pole uses the existing north terrain.
- [Terrain checks](views.json) include 1,484 × 833 high-detail coverage before and after a pan, the north pole, wrap and portrait. [Delayed and corrupt data](stream.json) and [recovery](recovery.json) include a held group of terrain requests, corrupted polar data, touch and the south chart. [Gestures](gestures.json) and [clearance](clearance.json) exercise navigation, interrupted flight and the 750 m Globe floor at five positions.

## Reproduce

From the source root, use Python with NumPy, Pillow, Playwright and its Chromium installation. All browser scripts support `--browser` with an executable path. The first two start their own loopback servers. The next three use the prepared kit's 02-Preview.bat. Replace SITE with the public-site directory and TIFFS with the original input directory. Only check_wac requires the eight original files. Run bench.py against the previous public-site in a different output directory for comparison.

```sh
python -B development/run55/bench.py SITE qa/bench --visual
python -B development/run55/stream.py SITE qa/stream
python -B development/run55/browser.py http://127.0.0.1:8855 qa/views
python -B development/run55/browser.py http://127.0.0.1:8855 qa/gestures --gestures
python -B development/run55/images.py http://127.0.0.1:8855 qa/photos
python -B development/run55/check_wac.py TIFFS SITE/wac-v1
python -B development/run55/edges.py SITE/wac-v1
npm test --prefix frontend -- --testTimeout=45000
npm run lint --prefix frontend
npm run build --prefix frontend
python -B -m unittest discover -s tools/lola_tiles
python -B run_atlas.py --self-test
```

Run 55 passed 504 frontend and 19 Python tests with 11 and 2 skipped respectively. TypeScript and production build passed with a bundle size warning. Lint exited successfully with 107 warnings including React warnings for mutable Three.js objects. Asset self-test passed. The extracted viewer upgraded a copy of the Run 54 site on Linux. Verification counted 19,835 files and 4,681,334,085 bytes. The localhost check returned 2,375.5 m for 15° N, 180° E and passed the CORS, terrain, north and WAC probes.

Browser testing used Linux Chromium with software WebGL2. Windows batch launch, hardware frame times, long-session memory use, phones and public hosting remain unmeasured. The results cover rendering and data handling only.
