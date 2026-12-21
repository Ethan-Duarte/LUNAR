# Run 56 · Rotation and distance

See [local installation](../../PUBLIC_LOLA.md) for the prepared viewer, [system tests](../../TESTING.md) for wider regression coverage and [Apollo 11](APOLLO11.md) for the independent historical-site research.

## What changed

A core-centered Globe camera carries a spherical sampling mesh with it. The shader rotates the vertex direction with the current camera basis times the transpose of the original basis. Elevation, imagery and the Sun retain lunar coordinates. A compatible projection and scale are required. Tiny floating-point differences in the field of view no longer trigger a rebuild. The renderer still draws each view. Mesh replacement and texture transfers are separate operations.

Each level covers the full visible surface. Required pages take priority. Spare terrain pages extend as far as 620 grid intervals beyond the normal Globe view, about 73 km at 256 px/° when the budget permits. The large cache allows 910 intervals. Up to 40 or 64 spare pages respectively can be included, subject to the overall quality budget. Once the camera travels beyond 28% of this margin, a refill starts if the remaining set cannot cover a 62% margin. Useful work can finish through small changes of direction.

The wider guard costs more at startup. In the test below 35 terrain pages were selected initially instead of 12. Image requests have a separate 85 or 135 km guard. Limiting speculative image loads to the geographic bounds of the camera cone reduced unnecessary eviction. The texture atlas still has 12 or 20 image layers. Changes of scale, projection, viewport or quality can require a new mesh. Rapid travel outside the resident area and cold starts can still use a coarser full frame.

## Matched rotation replay

[Before](before.json) and [after](after.json) used prepared Run 55 and Run 56 sites respectively. Chromium with SwiftShader WebGL2, 760 × 570 window, 760 × 439 canvas, medium detail, normal cache, Sunlight now, 30 May 2026 at 18:00 UTC, 8.5° N, 31.4° E, 58 km above the reference sphere. Each of six left-button strokes used eight pointer moves separated by at least 40 ms. Horizontal offsets were +460, +460, −460, −460 px, then vertical offsets +270, −270 px. The test waited for readiness between strokes. After warmup the server added 180 ms to .bin and .webp responses.

| During motion and settling | Run 55 | Run 56 |
| --- | ---: | ---: |
| Terrain worker view submissions | 34 | 2 |
| Large buffer payloads, bytes | 163,694,172 | 0 |
| New terrain layer transfers | 6 | 5 |
| New WAC layer transfers | 3 | 3 |
| Request starts including cancellations | 22 | 8 |
| Indexed terrain draws at 16 px/° | 9 of 94 | 0 of 58 |

The test inspects the actual terrain shader uniforms at drawElements. It counts texSubImage3D layers using the 514 and 1,856 pixel dimensions and bufferData payloads over 250,000 bytes. It excludes startup, small lookup updates and other rendering costs. Scheduling changes draw counts. This is evidence of retained detail on the recorded route. No frame-rate or network latency prediction follows.

[Blocked requests](hold.json) used the first four strokes, holding all seven new image and terrain requests until the return completed. All 39 recorded draws retained 256 px/° and positive image strength. No new terrain or image layers were uploaded. At each stop the coverage pass found zero missing or sky pixels. This exercise stays inside the prepared area.

[Return test](bench.json) moved by three 12 px drags and jumped to 33.35° E, 36.28° E and back. Every small drag and the return used zero new view jobs, texture uploads, large buffers or file requests. Start and return screenshots had the same SHA-256, b58bb8c6150754569eb8bb8f95d7034140cacd907f589a97f9b4e27c2156bd73. The [first attempt](pre-cap-bench.json) reloaded three WAC layers on return. It failed the original assertion. The cap fix passed it unchanged and reduced uploads on the separate [travel test](images.json) from [91](pre-cap-images.json) to 55 including the initial valid view. A corrupt WAC response left topography available. The seam and polar cases passed.

## Measure

Right-drag a line or right-click and choose the second point. On a touch device choose Measure and tap twice. The route remains anchored to the Moon during ordinary left-button orbit. Escape or × clears it. Surface pan uses Alt + right-drag. The tool belongs to the main 3D canvas. It leaves the observer and the planning simulation alone.

A ray intersects the display height field at each endpoint. Given the resulting Moon-centered unit vectors a and b, the result in km is 1737.4 × atan2(|a × b|, a · b). This is the shorter arc on the reference sphere. It excludes ascent, detours and terrain roughness. The display grid, picking and pixel scale limit endpoint precision. Antipodes have many equivalent semicircles.

The [ruler replay](measure.json) measured 11.8 km during dragging, 22.8 km at release and 22.8 km after rotating. The actual value stayed equal within 0.00000001 km. It also exercised two clicks, emulated touch, crossing 180°, sky rejection, both clearing actions, South pole, a portrait viewport and absence of observer selection. Unit tests cover coincident and antipodal directions, seams, the pole, endpoint radii and right-handed camera transport.

## Other checks and scope

- [Whole-view evidence](views.json) includes 1,236,172 terrain pixels before and after a high-detail polar pan, a close north view, longitude wrap and portrait. [Input checks](gestures.json) include interruption and [clearance](clearance.json). [Cold jump](stream.json) required whole-view fallback while data was blocked. [Recovery](recovery.json) includes corrupt polar data and touch. These terrain and navigation checks ran before the final WAC-only prefetch refinement. Rotation, blocked requests, return, ruler and imagery were repeated on the exact final viewer files.
- Linux CPU rendering only. No Windows GUI, physical phone, target GPU timings or live deployment tests. Visual inspection covered the ruler, imagery and polar view. Camera clearance and display continuity are software checks. They do not validate physical shadows, instrumental heights or routes.
- [Upgrade verification](upgrade.txt) used an existing Run 55 site. It checked 19,835 files and the local HTTP endpoint, including a 2,375.5 m elevation sample at 15° N, 180° E. The guard against multiple links rejected an earlier scratch copy made with hard links. A fresh upgrade using ordinary files passed without changing the guard.
- Node 24.24 produced a static TypeScript/Vite build with a chunk-size warning. Vitest passed 508 tests with 11 skipped, lint completed with 107 warnings. The LOLA Python suite passed 19 with two skipped and the Atlas self-test passed. No raw global source regeneration was needed for the upgrade.

## Repeat from the review source

Install the development dependencies with npm ci in frontend. For browser checks use Python with Playwright and Chromium. Each accepts an optional --browser executable path. Set SITE and OLD to the extracted public-site folders for Run 56 and Run 55, respectively. The last three commands use the running Run 56 local preview. Screenshots are generated locally.

~~~sh
npm test --prefix frontend -- --testTimeout=45000
npm run lint --prefix frontend
VITE_LUNAR_STATIC=true VITE_LUNAR_TERRAIN=self npm run build --prefix frontend
python -B -m unittest discover -s tools/lola_tiles
python -B run_atlas.py --self-test
python development/run56/rotate.py "$OLD" qa/before.json
python development/run56/rotate.py "$SITE" qa/after.json
python development/run56/rotate.py "$SITE" qa/hold.json --freeze --far --delay 0
python development/run56/bench.py "$SITE" qa/bench --visual
python development/run56/ruler.py "$SITE" qa/ruler
python development/run56/stream.py "$SITE" qa/stream
python development/run56/browser.py http://127.0.0.1:8856 qa/views
python development/run56/browser.py http://127.0.0.1:8856 qa/gestures --gestures
python development/run56/images.py http://127.0.0.1:8856 qa/images
~~~
