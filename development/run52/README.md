# Camera terrain · Run 52 · 18 December 2026

The standard global WebGL viewer now requests the terrain under the camera. Use the [public site instructions](../../PUBLIC_LOLA.md) to update a prepared Run 51 site or build a new one. The prebuilt updater runs on the host. Visitors only need the updated viewer and the existing terrain service.

## How it works

- A globe orbit uses the camera ray. Local orbits track the surface target, including pan. Flights suspend requests. Overview distances above 650 km retain the original globe. An oblique ray beyond 850 km also falls back. A change of scale or movement of roughly one quarter of the current half-width re-centres the detail. Distance is a 3D chord, so the longitude seam is continuous.
- For a new area, a 38.4 km first pass precedes a larger window. At low latitudes the full widths are 122.88 km and 184.32 km, with the wider setting above 86 km range. The footprint narrows toward the poles to limit network and memory costs. Requests coalesce for 110 ms. A worker verifies the existing [Run 51 pack](../run51/README.md), caches decoded blocks, resamples the original 256 px/° elevations on a 120 m display grid, and rejects obsolete replies. A complete previous surface can stay visible while the next is fetched. On error the status falls back to Atlas.
- The outer part of the display grid tapers to the actual drawn globe or the regional background. The south-pole mesh gives the original 80 m tier priority. Where it overlaps the coarser polar map, the moving grid is sampled within that same map, including by its shadow rays. An early implementation drew a bright quadrilateral at 84.3° S because shadows stopped at the moving boundary. The same view after integration removed that hard edge. Existing higher-detail local maps remain on top.
- The new layer affects 3D display, viewing clearance and picking. It does not switch the terrain selected for observation or base analysis. Panning does not move the registered observation point. Select the global analysis explicitly for native results. The polar statistics overlays, mission-specific scenes, flat map, portable viewer, legacy local processor and Atlas-only flag retain their previous data paths.
- Underlying data, provenance, accuracy and gap limits remain as [documented](../../PUBLIC_LOLA.md#scientific-limits). The global grid does not replicate the pole's finer spacing everywhere. Display shading is a finite visual approximation. The far horizon, rapid motion, regional joins and very wide views can show resolution changes. The normal viewer supports up to four simultaneously loaded site charts alongside this streamed layer. No new scientific validation is claimed.

## Rehearsal with real inputs

- Chromium 158.0.8127.0, Playwright and software WebGL on Linux, low detail, local HTTP. The [control](atlas-control.json) used Run 51 with streaming disabled. The [update](follow.json) used the ordinary preview URL. After zooming in on the same sunlit crater, the latter registered 21 distinct terrain URLs including the index and zero pins. The control registered zero. Screens were inspected at the crater and near the [polar boundary](edge.json). The check at 15° N, 180° E moved the camera to about 15.516° N, 179.422° W with unchanged observation inputs. Base retained that view, then South pole restored the regional chart.
- The [observation and design rehearsal](observation.json) recovered 2375.5 m at 15° N, 180° E and 720 bearings, exercised native design export, restored Atlas, and reloaded the project. The [fault test](index-fault.json) rejected a damaged index without a native table and succeeded on retry.
- The [updater check](check_update.py) verified both viewer copies, repeat application, restore, refusal of custom content, rollback on an injected write failure and unchanged metadata on all 16,849 terrain files. The updated files matched all 183 viewer assets in a clean kit byte-for-byte. A full site audit verified 17,032 files and 2,980,384,831 bytes, including hashes of all 16,848 compressed data objects against the pinned index.
- TypeScript, Vite, the local asset self-test and lint completed. Lint reported 82 warnings. Vite flagged bundle size. One coincident-links test exceeded the default 5 s timeout during concurrent rendering. The unchanged default frontend suite then passed standalone with 491 passed, 11 skipped, including six new camera and grid checks. The Windows picker, batch launchers, physical GPUs, mobile memory limits and live hosting were not tested here.

## Reproduce

From the source root, follow the self-hosted production build in PUBLIC_LOLA.md. Use Python 3.12 with NumPy, Playwright and its Chromium installation. Set $site to the absolute path of the already prepared public-site folder. Each test starts its own local HTTP server. Use --browser with a Chromium executable if needed.

~~~powershell
npm.cmd test --prefix frontend
npm.cmd run lint --prefix frontend
py -3.12 -B run_atlas.py --self-test
$site = Read-Host 'Full path of public-site'
py -3.12 -B development/run52/pan.py "$site" ..\camera-check
py -3.12 -B development/run52/pan.py "$site" ..\polar-check --polar
py -3.12 -B development/run52/pan.py "$site" ..\atlas-check --control
py -3.12 -B development/run51/browser.py "$site" "$site" ..\design-check --same --gpu
py -3.12 -B development/run51/browser.py "$site" "$site" ..\fault-check --same --gpu --fault
~~~

For maintainers, generate the updater from a clean self-hosted build and the original public kit ZIP. To reproduce the rollback tests, use a disposable extracted copy with a prepared site. The test replaces the disposable site entry point during fault injection. Never run this test on a working installation.

~~~powershell
py -3.12 -B tools/run52/pack.py ..\LUNAR-Global-Run51.zip ..\LUNAR-Camera-Update-Run52.zip
Expand-Archive ..\LUNAR-Camera-Update-Run52.zip ..\test-updater
$disposable = Read-Host 'Disposable copy of a prepared Run 51 kit root'
py -3.12 -B development/run52/check_update.py "$disposable" ..\test-updater\LUNAR-Camera-Update-Run52 --disposable
~~~
