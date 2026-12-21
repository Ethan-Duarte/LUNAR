# Run 57 · Retained polar terrain and Apollo 11 camera registration

18 December 2026. [Local installation](../../PUBLIC_LOLA.md) · [Browser replay](#replay) · [Camera evidence](#apollo-11).

## Why rotation caused the regression

Globe can carry a spherical mesh with the camera because the camera normally points through the center. Looking at the south pole from a local orbit breaks that assumption. The old system kept choosing new sets of longitude tiles and building camera-dependent meshes. The broad base map became visible while the next set was being assembled. Increasing the rate of those updates still allowed the same failure.

South pole now keeps a body-fixed concentric mesh. It retains the central 80 m LOLA survey and a four-layer stereographic height texture around it. Orientation and view-dependent shading still change on a draw. Camera yaw, pitch and local zoom no longer require terrain work after warmup. Turning stops when the drag ends. The central chart blends over the last 18% of its inscribed radius. The four 3072 × 3072 grids have 120, 240, 480 and 960 m projected spacing with overlap at 90–98% of each half-width. This keeps detail tied to position across a rotation, including near the image boundary. The far field uses coarser samples. The stack has 39,644,930 compressed bytes, about 72 MiB decoded plus 72 MiB on the GPU before temporary copies. The separate 80 m grid already existed. This is a display optimization. Analysis still reads the original data.

After warmup, the same four mouse strokes crossed both azimuth and elevation. Each used eight mouse moves on a 760 × 570 Chromium viewport with WebGL2 software rendering, low detail and fixed clock. The close test followed 42 wheel inputs. Counted events include settling between drags. The older tests were stopped after the four stroke counters printed while waiting for the final GPU readback. They provide event counts, without a final coverage image. Damping also changed, so frame counts do not measure speed.

| View | Worker view submissions | New terrain layers | Draws using the 16 px/° fallback |
| --- | ---: | ---: | ---: |
| [Run 56 wide](wide56.txt) | 36 | 24 | 97 / 1182 |
| [Run 57 wide](wide.json) | 0 | 0 | 0 / 32 |
| [Run 56 close](pole56.txt) | 38 | 143 | 495 / 1283 |
| [Run 57 close](pole.json) | 0 | 0 | 0 / 32 |

Both new traces had zero large mesh uploads and zero .bin or .webp requests during the strokes. The pole mode does not use the equatorial WAC layer. These observations concern reloads, not guaranteed frame time or all camera positions. The cache covers a target within 350 km and an eye within 1050 km of the polar reference point. Large displacements, changes in rendering quality and cache size can change the selected resources. The reference traces concern the prepared global edition, with the 3D terrain active. A [Globe out-and-back test](globe.json) also withheld new tile transfers on the way out and back. All 19 recorded terrain draws used 256 px/° and active imagery.

[Medium detail](detail.json) and [overview](finalwide.json) repeat the test with Inspect shadows after tightening the coverage diagnostic. The final diagnostic checks the fragment and all four normal samples against the outer polar grid. Each trace recorded 32 terrain draws with zero fallback draws. The final images had zero missing surface pixels. The earlier two low-detail traces predate this stricter check.

[Grid checks](overlaps.json) compare 32,730 points per overlap in native meters. The 80 m vs 120 m grids differ by a median absolute 0.66 m, with 95th percentile 2.77 m at radii 135–163 km. Differences grow at coarser levels. This tests orientation and continuity between related data sets. Independent validation of surface heights and shadow predictions would require other observations.

## Camera and measurement

In Globe, Horizon uses the sphere tangent angle asin(r/d), where r is the radius including display height under the eye and d is the eye distance to the Moon's center. Shift-drag up or down for a fraction of this angle. The camera maintains the fraction as it zooms. Overhead removes the tilt. Irregular terrain and distant mountains can shift the actual visible skyline. [Browser journey](journey.json) covers both buttons, orbit, zoom, the gesture and restoration of the core direction.

The ruler accumulates the shorter arc of each edge. Its area is the absolute solid angle of a simple loop, reduced to the smaller region, multiplied by (1737.4 km)². Signed triangles use twice atan2 of the scalar triple product and the sum of 1 and the three pairwise scalar products. Invalid crossings, collapsed or antipodal edges are rejected. It measures map area. It omits topographic slope and line-of-sight obstructions. The [input replay](measure.json) includes right-drag, rotation, four vertices, closure, undo, triangle closure, touch and the date line. Analytical tests cover an octant, a square meter, reverse winding, seam and polar cases. Disable the tool with Escape before placing a new observer.

## Apollo 11

**Goal.** Register one real pair of Apollo photographs inside LUNAR and test where a lunar terrain model and map can support a historical view. The site geometry and hardware share the main Three.js scene and a single transform at 0.67416145° N, 23.47315621° E. The near-surface camera replaces the live view only while comparing. A local NAC mesh takes the place of the global shell for this view to avoid covering the camera with a second, lower-resolution surface. Returning restores the live rig. No second canvas is created. There is no unrestricted fly-through across the local grid boundary.

**Fixed inputs.** [LROC mapping](https://data.lroc.im-ldi.com/lroc/view_rdr/SHAPEFILE_APOLLO_11) supplies the LM descent stage, flag, solar wind collector and photo stations. [LROC stereo product](https://data.lroc.im-ldi.com/lroc/view_rdr/NAC_DTM_APOLLO11) supplies 2 m elevations. A [0.50 m orthophoto](https://data.lroc.im-ldi.com/lroc/view_rdr_product/NAC_DTM_APOLLO11_M150361817_50CM) covers the central 360 m at 0.5 m per texel. The outer texture samples the same product at 2 m. These are orbital samples, so the immediate foreground appears soft at astronaut height. The local mesh uses east, up and south axes, with curvature correction −distance²/(2R) and 2, 6 and 12 m posts with distance. The model is an illustration in meters with fixed lighting. The archive time is independent of the simulation clock.

**Registration method.** [NASA's camera description](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11-hass.html) gives a 10 mm grid. The visible crosses are approximately 742 px apart. A nominal 61.1 mm lens gives 4533.62 px focal length. [Pustynski and Jones](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11Photogrammetry.html) discuss focus dependence and station uncertainty. Principal point assumed at scan center. At each mapped station we assume the lens is 1.4 m above the DTM, trace a geometric skyline out to about 2.6 km and fit yaw, pitch and roll by robust least squares. Bearings increase from north toward east. Roll is a local positive Z rotation of the Three.js camera. The fit uses the horizontal LM center (manually picked at x=1380 or 1960) and alternating unobstructed skyline columns. We mask a central region with equipment. The remaining alternating columns are withheld from fitting. No independent horizontal or vertical stretching is allowed. The station slider interpolates poses over sampled terrain and hides the scan between them. This path is hypothetical.

| Scan | Mapped range | Bearing / pitch / roll | Held-out skyline RMS on scan | Actual browser RMS |
|---|---:|---|---:|---:|
| [AS11-40-5961](https://www.lpi.usra.edu/resources/apollo/frame/?AS11-40-5961) | 60.02 m | 284.18° / −8.25° / −3.90° | 10.10 px (25 columns) | 1.65 px |
| [AS11-40-5962](https://www.lpi.usra.edu/resources/apollo/frame/?AS11-40-5962) | 37.05 m | 283.71° / −0.43° / −3.93° | 4.79 px (21 columns) | 0.65 px |

[Fit](fit.json) uses 3900 px scans. [Independent rendering check](rendercheck.json) reads the first bright sky-to-ground transition in each 564 px rendered scan and terrain screenshot at the withheld columns. Maximum absolute offsets were four and two displayed pixels. These correlated samples of the same photographs measure skyline coincidence only. No camera precision or full photographic reproduction follows. At 1.2–1.6 m lens height the refitted RMS changes from 10.88 to 9.20 px and 4.76 to 4.98 px respectively.

**Where it misses.** Eagle projects high. The center ground point under the LM projects at y≈1351 and 1902 versus visible lower foot contacts near y≈1480 and 2020. The center and the photographed feet are different points, so these are qualitative offsets. The station terrain also sits below the model center in both cases. The [confidence raster](https://data.lroc.im-ldi.com/lroc/view_rdr_product/NAC_DTM_APOLLO11_CONF) gives codes 1 around Eagle and 255 at both station picks. We have not interpreted those codes as metric accuracy. Station 5961 belongs to a group of exposures. Verify the quality mask, crosshair coordinates, additional equipment and a separate third image before fitting more parameters. Leave the DEM, map positions and scan geometry intact.

## Replay

Use [the prepared local site](../../PUBLIC_LOLA.md). From the source root, with Python 3.12, NumPy, SciPy, Pillow, Playwright and a local Chromium, run the following. Pass the unpacked site as the first argument and a new output folder or file as the second argument. Supply --browser and the existing browser executable path if needed. The tests run a temporary loopback server.

~~~powershell
$site = Read-Host "Path to prepared public-site"
$qa = Join-Path ([IO.Path]::GetTempPath()) ("lunar57-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $qa | Out-Null
python development/run57/rotate.py "$site" "$qa/wide.json" --pole --quality low
python development/run57/rotate.py "$site" "$qa/close.json" --pole --wheel 42 --quality low
python development/run57/rotate.py "$site" "$qa/detail.json" --pole --quality medium --wheel 46 --inspect
python development/run57/rotate.py "$site" "$qa/finalwide.json" --pole --quality low --inspect
python development/run57/rotate.py "$site" "$qa/globe.json" --freeze --quality low
python development/run57/ruler.py "$site" "$qa/ruler"
python development/run57/journey.py "$site" "$qa/visit"
python development/run57/rendercheck.py "$qa/visit"
python development/run57/compare.py
python development/run57/south.py "$site/display-v1" "$qa/cache"
~~~

The photo data are already included. To reproduce from the originals, use the [NAC product links](https://data.lroc.im-ldi.com/lroc/view_rdr/NAC_DTM_APOLLO11) to download NAC_DTM_APOLLO11.TIF, NAC_DTM_APOLLO11_CONF.TIF and NAC_DTM_APOLLO11_M150361817_50CM.TIF. In a spare source copy, run `python development/run57/register.py` with those three paths in that order. This regenerates the site meshes, textures, poses and fit records. [controls.json](controls.json) includes pins for these three files, both LPI scans and the mapping archive. See [Run 56](../run56/APOLLO11.md) for the station extraction.

**Release tests.** TypeScript/Vite build and frontend asset server passed. 510 frontend tests passed, 11 skipped. Python tile suite had 19 passes and two skips. Lint completed with warnings. The extracted static kit upgraded a complete Run 56 installation into a separate 19,845-file site. The preview on 8857 passed local HTTP checks including byte checks on all ten new files. This used Linux and software Chromium. Windows launcher clicks, the host GPU, remote hosting and independent mission validation were outside this run.
