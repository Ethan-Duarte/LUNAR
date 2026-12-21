# LUNAR · Full-view terrain · 18 December 2026

[Host instructions](../../PUBLIC_LOLA.md) · [Run 52 capture](Run52.png) · [Run 53 capture](Run53.png) · [Wider oblique view](wide.png) · [Panned across 180°](panned.png)

## What changed

Run 52 used a moving square and faded to the background near its edges. In sunlight, elevation and slope views on a configured global WebGL site, Run 53 uses the complete camera frustum. The full visible area gets one terrain tier. No observation pin is needed. The screen can change resolution as one unit.

- **Raster selection.** The eye, orientation, FOV, drawing-buffer height and detail preference set a candidate level. The target sample pitch at the estimated nearest range is 1, 1.6 or 2.5 screen pixels on high, medium or low. This heuristic ignores relief within the conservative shell and is subject to source and memory limits. It supplies no bound on projected geometric error. Frustum planes and a ±12 km lunar shell retain conservatively visible pages with a filter margin. If the set would exceed 226, 176 or 116 pages, the whole view backs off a level. Large cache allows 24 more and a wider prefetch band. The initial overview is the existing 16 px/° DEM.
- **Delivery.** The worker authenticates page data, caches decoded pages and builds a complete view. A request ID prevents late installs. If the previous page set still covers the changed view it can stay on screen. Otherwise the whole view falls back to the overview. A pause of about 145 ms allows a new request. Failed checks leave an atlas fallback. Change zoom or cache setting to retry. Visible transitions can still occur, particularly during large camera moves. There is no guarantee of instant full resolution over a slow network.
- **Geometry.** A cubed sphere uses a priority-split quadtree with 16 × 16 cells per leaf. Coarse edges include finer neighbor vertices across face and level boundaries. Tessellation varies with projected size and budget, even though the height grid is shared. Vertex displacement, per-fragment normal stencils and visual shadow rays use the same sampler. Rays can leave the view and then use the overview. Shadows have a finite distance and sample budget reduced in motion. The camera, picking and marker display use a CPU sampling counterpart. GPU heights use half-float kilometres and may differ from CPU interpolation. Quantitative horizons, site elevation, exported plans and solar calculations use the original separate analysis sources.
- **Polar and mission charts.** Higher resolution charts are chosen only if a bound on all visible ray hits fits inside a guarded inscribed circle. A first pass had mixed tiers over the south pole. After the change the outer camera used a uniform global level and a close view used 80 m throughout. A tilted view can retain global terrain even when its centre lies within a local map. The two polar rasters and up to four loaded site maps are eligible. Extra sites do not disable streaming. Mission scenes, thematic analysis overlays, flat Atlas, local-service mode and the portable build retain separate rendering paths. Append ?terrain=legacy to inspect the older camera renderer.
- **Data.** The immutable [native pack](../run51/README.md) supplies the mid-latitude 256 px/° pages. The [builder](../../tools/lola_tiles/display_pack.py) adds horizontal reductions near converging meridians and 128, 64 and 32 px/° tiers. Each output cell averages a rectangular block of signed raster samples, rounding in 0.5 m increments, ties to even. The display levels are not area-weighted scientific products. The tier refers to latitude spacing. Horizontal stride varies by latitude to reduce oversampling. Cell centres, wrapped gutters, adjacent-band interpolation and shared pole means prevent independent tile edges. A 256 px/° grid has roughly 118 m north–south spacing. Uniform tier does not imply uniform laser coverage, identical apparent sharpness or 80 m detail everywhere.
- **Cost.** The maximum 250-page height array alone occupies about 126 MiB. CPU staging, old/new overlap, worker caches, local charts, the base DEM, textures and the framebuffer require additional memory. Start with Normal cache. Low-end device latency and sustained motion remain open checks. A visitor fetches view-dependent data. No service credentials are embedded.

## What was checked

[Navigation](navigation.json), [wide high-detail polar case](polar.json), [polar zoom](zoom.json), [corruption and resize](recovery.json) and [planner](planning.json) use actual native files and a production browser build. The last build also keeps the renderer enabled for more than four loaded local charts. The zoom and corruption checks ran again on the extracted kit. A scene with more than four charts was not separately exercised.

The opt-in ?tileAudit=1 diagnostic renders the same camera, mesh and height lookup into a terrain-only offscreen target. It checks every covered pixel centre plus four normal-stencil directions for a missing page, distinguishes local refinements from the global tier and counts 25 screen regions including corners. Clear pixels count separately. This tests data coverage. It cannot establish terrain accuracy, pixel-perfect radiometry, a minimum frame rate, or freedom from all possible artifacts. An independent welded-edge incidence test and analytic ray-grid cases complement the pass. The 16 px/° atlas is resident and requires no pages.

| Browser checks | Result |
| --- | --- |
| 13 settled frames, software WebGL, Chromium 158 | 7,212,595 terrain pixels, 423,275 clear pixels, 0 missing, 0 frames with mixed tiers |
| Unpinned zoom, 870 × 670 | All 582,900 pixels at 256 px/° |
| 15° N near ±180°, then pan and Base | 256 px/° throughout. Observer stayed fixed. Settled camera matched after opening Base |
| 84.3° S, 0° E, 1230 × 670, High | 814,793 and 799,581 terrain pixels in two views. Both at 256 px/° |
| Polar zoom, 720 × 670 | All 482,400 pixels at 128 px/°, then all 482,400 at 80 m |
| Corrupted one decoded sample byte, re-compressed | SHA-256 rejected the block. Full fallback. Retried with Large cache, then resized and changed Low to Medium |
| Native analysis regression | Corrupt native index rejected. 15° N, 180° E gave 2375.5 m and 720 bearings. Base calculation, Atlas switch and re-import passed |

The first pan assertion compared two instants while controls were still damping. The final test waits for consecutive stable observations before comparing camera states. The two polar screenshots use high detail, the same site, screen dimensions and 09:58 UTC daylight sample on 18 December 2026. The Run 52 automated screenshot exceeded its timeout and the immediate diagnostic capture succeeded at the same state. Its separate low-detail sequence passed. The frames illustrate rendering differences. Terrain-dependent camera positions can vary slightly.

## Reproduction

Use the [host guide](../../PUBLIC_LOLA.md) to obtain a public-site. For browser checks use a development checkout with Python, Playwright and Chromium. The scripts start a temporary loopback server. Append --browser and the executable path to choose a specific Chromium. The last command requires the raw quadrants.

~~~powershell
$site = Read-Host 'Path to prepared Run 53 public-site'
python -B development/run53/verify.py
python -B development/run53/view.py "$site" qa-navigation
python -B development/run53/view.py "$site" qa-wide --polar --quality high --width 1650
python -B development/run53/view.py "$site" qa-zoom --inside --width 1080
python -B development/run53/failure.py "$site" qa-fault
python -B development/run51/browser.py "$site" "$site" qa-planning --same --fault
python -B development/run53/check_samples.py "$site" (Read-Host 'Folder with the 4 IMG files')
~~~

- Verified all four PDS quadrants, rebuilt the native index, and independently compared 2,240 display values with the corresponding raw means including wraps and gutters. The first display release pins the derived index SHA-256 in both Python and the viewer. The upgrade from native data reproduced it. The public site passed full verification with 18,628 files, 4,413,188,643 bytes and largest file 25,349,431 bytes. The extracted kit's preview handler passed a loopback URL check of both indices, CORS, four display levels, native samples and bounds.
- Node 24 production TypeScript/Vite build passed, with a chunk size warning. Frontend suite with a 45 s test timeout passed 495 tests, 11 skipped. Python discovery under tools/lola_tiles passed 19 tests, 2 skipped. The Atlas asset self-test passed. Windows launchers, the physical host GPU, mobile GPUs, public hosting and a production CDN were not exercised. No deployment or scientific model change.
- Background on [visible tile selection](https://cesium.com/learn/cesium-native/ref-doc/selection-algorithm-details.html), [multiresolution terrain](https://developer.nvidia.com/gpugems/gpugems2/part-i-geometric-complexity/chapter-2-terrain-rendering-using-gpu-based-geometry) and the [original NASA data](../../tools/lola_tiles/products.json). Specific budgets, data checks and rendering choices are local engineering decisions.
