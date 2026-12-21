# LUNAR · Global LOLA for every visitor

Run 57 · 18 December 2026 · Windows host guide

The simplest deployment is a single Cloudflare Pages Direct Upload project. It serves the viewer and the terrain over HTTPS. The visitor opens one link. No account, credentials, Python server, raw file selection or download of the whole Moon is required on a visitor’s computer. Keep the originals for reproducibility. They stay on your drive.

## Check which viewer opened

Open **02-Preview.bat** in the new kit. It uses http://127.0.0.1:8857/?run=57. Look for **R57** at the lower left. A page saying **Following camera** is an old build. Close the old tab. If a process already uses 8857, stop that process if it is your earlier preview or run the same preview command with --port 0 for a free port.

In Globe drag with the left mouse button or one finger. The Moon rotates about its center. A wheel or pinch changes height above the local terrain. Globe stops 750 m above the displayed height. Local views keep a separate 25 m camera floor. These are navigation settings. Neither changes the observer height. The polar cap uses a same-scale NASA stereographic grid in place of converging meridians. The north cap has a native pitch of 120 m, then 240, 480, 960 or 1,920 m at lower levels. The cylindrical grid is about 118 m at the equator at its finest. The 256 px/° label describes the global display level.

## Camera, survey and ruler

- In **Globe**, **Horizon** tilts toward the local spherical limb without selecting an observer. Shift-drag up or down (or drag with the middle mouse button) to choose an intermediate pitch. Orbit or zoom while tilted. **Overhead** restores the view through the center. Real relief can move the visible horizon off center.
- In **South pole** wait once for **R57 · South pole · Resident LOLA**. Rotate with the left button. The mesh, polar relief and survey stay fixed during a local orbit. The image updates as your perspective changes. Directional shadowing remains active. Choose **Inspect shadows** by clicking **Deep shadows** if the Sun is very low. The display fill has no effect on the analysis. These viewing controls apply to the 3D Sunlight, Elevation and Slope modes.
- Right-click or right-drag to start a measurement. Alternatively choose **Measure** (ruler icon on narrow screens) and click, drag or tap. Click more locations with the left button. Drag to navigate. After three or more vertices, click the first dot to see area and perimeter. Crossed boundaries must be corrected. **↶** or **Backspace** reopens or undoes one point. **×** or **Escape** clears. Right-drag starts over. Alt + right-drag pans in local views.
- The map tool sums shortest arcs and reports the smaller enclosed area on a 1,737.4 km reference sphere. The endpoints follow the visible terrain. No slope correction is applied to length or area. Picking and elevation resolution limit precision. Measurement does not move the observer.
- The South pole display keeps the central 80 m LOLA survey and four fixed concentric levels in memory. Their terrain spacing increases with distance from the pole. A 39.6 MB compressed stack adds about 72 MiB each of CPU and GPU data plus transient loading memory. Moving the target more than 350 km from the pole or taking the camera more than 1,050 km away switches back to ordinary global streaming. Changing detail or cache settings can rebuild resources. Globe keeps its previous bounded tile system.

## Stand at Tranquility Base

Open **Sites → Apollo 11 · Match photographs** in 3D. Choose frame **5961** or **5962**. Use the lower slider, **Terrain** or **Photo** to compare the scan with the mounted equipment and terrain. The **Station** slider moves between the two mapped camera positions. The scan disappears between stations because those intermediate views are simulated. Choose either frame again to lock. **Exit** or **Escape** returns to the main controls. Direct links on the local server are http://127.0.0.1:8857/?apollo=5961 and http://127.0.0.1:8857/?apollo=5962.

These are two approximate photographic registrations. LROC mapped equipment and camera groups share one transform with a local NAC terrain mesh. The model uses fixed lighting and LROC orbital imagery for comparison, independent of the analysis clock and observer. Eagle and the equipment are illustrative. The visible skyline agrees more closely than the lander base, which is displaced vertically. The displayed RMS uses withheld columns of the same image and cannot certify the camera position. The real scans, reduced site data and polar display assets are included in the upgrade.

## Check the new imagery and cache

In Globe, keep **Sunlight now** selected and move to daylight over Mare Tranquillitatis. Try 8.5° N, 31.4° E on 30 May 2026 at 18:00 UTC. Zoom until **WAC 100 m** appears beside R57. A marker is optional. The label reports an active image layer, not a change to LOLA or a measurement of ground accuracy.

The public kit includes 1,200 overlapping image tiles. Only the needed area and a small guard are requested. Both caches are local to this viewer tab. Large cache gives more room for nearby imagery and height tiles. Distant views use the original 4K map. The extra brightness detail comes from [Arizona State University and NASA LROC](https://data.lroc.im-ldi.com/lroc/view_rdr_product/WAC_EMP_643NM_E300N0450_304P) at 643 nm. It fades between 57° and 60° latitude in each hemisphere. High latitudes retain the previous surface treatment. WAC is a display layer only. It supplies no heights or scientific lighting values. See NOTICE.

If the area is new, a whole-view fallback may briefly appear. If the image pack is missing or fails integrity checks, the terrain continues to work. Check wac-v1 and retry by changing the cache setting or reloading. Image detail is disabled on elevation and slope maps. The normal preview needs 64-bit Python and NumPy as before. The viewer and terrain data require no internet connection once prepared.

## Upgrade an existing Run 51, 52, 53, 54, 55 or 56 site

1. Stop the old preview with Ctrl+C. Extract **LUNAR-Global-Run57.zip** to a new folder outside the old installation and Git. Keep 5 GB free after extracting. Use the same 64-bit Python and NumPy as before.
2. Run **Upgrade.bat** and select the old **public-site** folder. It should contain **ldem256-v1** with index.bin, b and g. The old kit root or ldem256-v1 itself also works. The tool verifies and copies the native files, generates display-v1 from them, and checks a separate complete site. It does not change the original or require the IMG downloads. Repeating the same command recovers an interrupted build in the new folder.
3. Wait for “Verified public site” and “Ready”. Open **02-Preview.bat in Run 57** and hard-refresh with Ctrl+F5. Leave the console running. Continue with the browser check in section 2. To return to the previous version, stop this preview and use the original preview. A previous public deployment stays unchanged until you choose to publish the new folder.

If the folder picker is unavailable, run the following from the extracted Run 57 kit in PowerShell.

~~~powershell
py -3.12 -B .\tools\public_setup.py upgrade --from-site (Read-Host 'Old public-site folder')
if ($LASTEXITCODE -ne 0) { throw 'Stop and check the old terrain folder.' }
py -3.12 -B .\tools\public_setup.py preview
~~~

If the original native data are incomplete and cannot be copied, use the fresh installation procedure below with the original quadrants. Never paste the new viewer into an old public-site on its own. It also needs display-v1.

## 1 · Prepare a new installation from your existing files

- Extract **LUNAR-Global-Run57.zip** into its own short local folder outside Git and cloud sync. Use the folder that contains 01-Prepare.bat. Leave about 5 GB free in addition to the existing 8.49 GB of IMG files. The ZIP contains the built app, publisher tools and verified product metadata. It omits the raw rasters and generated 4.22 GB of native and display terrain.
- Double-click **01-Prepare.bat**. Select your Run 48 science folder or its data/lola/256ppd folder. The picker also accepts the folder directly containing the four original V4.0 IMG files. Keep the console open. After verifying file sizes, hashes and terrain controls it creates **public-site** in the extracted folder. Later invocations verify an existing release or repair it from the originals. Never use public-site for personal files.
- Wait for “Ready. Only publish this folder” and a path ending in public-site. Expect **19,845 files**, approximately **4.74 GB** total. The pack includes 1,200 image tiles plus their index. It contains 16,200 native regions, 648 regions of height bounds, a native integrity index and 1,596 display files including a separate SHA-256-pinned catalogue. The largest site file is 25,349,431 bytes. Different zlib versions can compress slightly differently.
- Double-click **02-Preview.bat**. It opens the normal website at http://127.0.0.1:8857/?run=57 and serves only public-site. Leave the window open while testing. Ctrl+C stops the preview. Directly opening index.html from Explorer cannot serve these HTTP resources.

If the buttons fail, open PowerShell in the extracted folder and run the equivalent commands one at a time. Use the same 64-bit Python 3.12 interpreter as the science kit. If needed, install NumPy with py -3.12 -m pip install numpy. The .bat scripts also try "python" on PATH.

~~~powershell
py -3.12 -c "import numpy; print(numpy.__version__)"
$data = Read-Host 'Folder with your four LDEM_256 IMG files'
py -3.12 -B .\tools\public_setup.py prepare --data "$data"
if ($LASTEXITCODE -ne 0) { throw 'Check preparation output' }
py -3.12 -B .\tools\public_setup.py preview
~~~

For a port conflict append --port 8766 to preview. If a checksum fails, retain the original data and investigate the specific file. If the directory contains unrecognized files, move personal files out or use a separate extraction.

### Only if the original four files are missing

The kit includes the PDS downloader and pinned catalogue. Allow about 14 GB free for raw data plus the site. The first command only estimates missing data. The second contacts NASA PDS. Rerun it to resume. Use the resulting 256ppd folder in step 1. Choose a separate parent folder outside the repo and public-site.

~~~powershell
$raw = Read-Host 'Parent folder for NASA files'
py -3.12 -B .\development\run46\terrain\fetch_lola.py --ppd 256 --out "$raw" --dry-run
py -3.12 -B .\development\run46\terrain\fetch_lola.py --ppd 256 --out "$raw"
~~~

## 2 · Check the browser

Open the standard preview URL. Choose **Globe**, rotate to a sunlit area and zoom in without selecting a pin. After loading, look for **Full view · LOLA 256 px/°** at close range. Check all four corners while panning and changing Rendering detail. The grid can change for the entire view with distance, tilt and memory budget. A finer map takes over only when it can cover the visible footprint. **Large cache** increases the page allowance and decoded working set for panning. Try Normal cache first. A hard reload or zoom change retries a failed request. A failed verification leaves the 16 px/° atlas visible.

Use **Sunlight now**, **Slope** or **Elevation** in the standard 3D viewer. Special polar analysis overlays, mission scenes and the flat map have separate renderers. Display shadows use an approximate finite ray trace. The display pyramid does not feed the observer or planner calculations.

1. For a separate numerical check, choose an initial observing site if prompted. Select Advanced → Observe. Enter latitude 15, east longitude 180, then Place an observer. The interface can normalize 180° E to −180°.
2. Choose Surface. Look for **LOLA 256 px/°**. Expand **Compare native global terrain** and choose **Trace 720 horizons**. Expect **2375.5 m** in the 256 px/° column, versus approximately 2324.8 m in Atlas. Save profiles and results to inspect the grid and index hash. This point is separate from the offline examples.
3. In Advanced → Base, place facilities or open a layout. Select **Use global LOLA for this design**, then **Evaluate design**. Check the terrain input evidence and save the complete project. The saved project retains this choice. A comparison or evaluation is deliberate because the worldwide grid can be coarser than a local chart. Changing the terrain setting requires recalculation.
4. Test another arbitrary location. The globe overview and original Atlas summary retain their own resolutions. The normal 3D view streams detail on camera movement. The camera layer does not change the recorded observer or the requested analysis grid. The native analysis works even in chart areas. The map used to place facilities remains an Atlas preview.

## 3 · Publish once, under your account

Use [Node.js 24 LTS](https://nodejs.org/en/download) with npm and a [Cloudflare account](https://dash.cloudflare.com/). Open PowerShell in the same extracted folder. Do not publish the ZIP, its root folder, a repository, a checkpoint, or your raw rasters. Only the generated public-site directory belongs online. You control the publication step.

~~~powershell
node --version
npx.cmd wrangler@4 login
npx.cmd wrangler@4 pages project create
~~~

Allow the Cloudflare login in your browser. If npm asks, allow it to install the Cloudflare Wrangler CLI. Choose a unique project name and set the production branch to **main**. The CLI creates a Direct Upload project. It is independent of Git. Cloudflare says switching this project to Git integration later requires creating a different project. Your existing GitHub workflow can remain independent. Avoid dashboard drag-and-drop, which is limited to 1,000 files. Wrangler handles up to 20,000, with a 25 MiB individual limit. See [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) and [Pages limits](https://developers.cloudflare.com/pages/platform/limits/).

When ready for a public deployment, run this block. Enter the project **name** without .pages.dev. If using a different Python executable, replace py -3.12 consistently. The verification step reads every compressed region.

~~~powershell
$project = Read-Host 'Cloudflare Pages project name'
py -3.12 -B .\tools\public_setup.py verify
if ($LASTEXITCODE -ne 0) { throw 'Verification failed. Do not publish.' }
npx.cmd wrangler@4 pages deploy .\public-site --project-name $project --branch main
~~~

Keep this window open for the upload. Reuse the same project if interrupted. Run npx.cmd wrangler@4 pages project list to find its production domain. Use the stable HTTPS production URL, which may include a suffix assigned by Cloudflare. The deployment-specific URL can change.

Double-click **03-Check-Live.bat** and paste the production URL. A PASS checks the viewer, release ID, cross-origin headers, both integrity indices, four display blocks, three native blocks, one bounds block and the known height. Repeat step 2 in a private window or a second device with the preview stopped. The remote check is a sample. It does not read the whole public site. If CORS fails, check that _headers is at the deployment root, the URL is direct with no redirect or login, and the project is serving the current release. Never paste tokens into LUNAR.

## 4 · Keep the GitHub Pages address

Follow the [GitHub Run 57 guide](GITHUB_RUN57.md). Use the verified production URL from step 3 as LUNAR_FULL_URL. This controls a visitor link only. The GitHub edition reads its 64 px/° files locally. The full viewer continues to use its 256 px/° files.

## Source rebuild for maintainers

Use only from the Run 57 source checkout, with a clean frontend/dist, Node 24, 64-bit Python 3.12 and NumPy. The prebuilt kit already contains the changed browser assets. No install or rebuild is required by visitors.

~~~powershell
npm.cmd ci --prefix frontend
$env:VITE_LUNAR_STATIC = 'true'
$env:VITE_LUNAR_TERRAIN = 'self'
npm.cmd run build --prefix frontend
if ($LASTEXITCODE -ne 0) { throw 'Build failed.' }
$kit = Read-Host "Path to the extracted Run 57 kit containing viewer"
Copy-Item -LiteralPath (Join-Path $kit "viewer\wac-v1") -Destination .\frontend\dist\wac-v1 -Recurse -ErrorAction Stop
py -3.12 -B .\tools\make_public_kit.py ..\LUNAR-Global-Run57.zip
Remove-Item Env:VITE_LUNAR_TERRAIN
Remove-Item Env:VITE_LUNAR_STATIC
~~~

The prebuilt kit is the simplest source of the verified display files. An existing Run 57 public-site/wac-v1 works too. Copy the whole directory after building. For an independent rebuild download all eight pinned TIFFs from tools/lola_tiles/wac_sources.json using the original filenames. Keep them outside Git. In a Python 3.12 environment with NumPy, Pillow 13.0.0 and libwebp 1.6.0, use the following in place of the Copy-Item line. The validator rejects a different encoder output until separately reviewed and pinned.

~~~powershell
$source = Read-Host "Path containing the eight original WAC_EMP_643NM TIFFs"
py -3.12 -B -m tools.lola_tiles.wac $source .\frontend\dist\wac-v1
~~~

The kit builder requires a new output filename. The prebuilt viewer manifest pins every included viewer asset. Keep the whole public-site tree together. In later releases never replace the contents behind an existing immutable terrain path with different data. Use a new version and new index pin. The upgrade copies only the original verified native terrain into a separate folder. For unrelated viewer changes, build a fresh upload folder to exclude stale JavaScript.

## Scientific limits

The source is [NASA PDS LRO LOLA LDEM_256](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/cylindrical/img/) V4.0. The grid has 256 pixels per degree, approximately 118 m north–south sample spacing on a 1,737.4 km sphere. Spacing does not establish topographic accuracy or local laser density. The nearest polar half-cell is inferred. A native calculation uses sampled ridges out to 300 km. It cannot resolve equipment-scale obstructions. Modelled line of sight, link margin and energy are exploratory. Reproducing the local calculation checks numerical consistency and says nothing by itself about agreement with a mission or JPL shadow map.

Zooming and panning in the 3D view automatically request the index and nearby blocks, including before a marker is placed. A cold trace can use tens of MB at high latitudes. Latitudes, dates and designs are never sent as analysis requests. A hosting provider can infer approximate geography from the requested regions and sees ordinary request metadata. A secure modern browser is required for integrity checks. Missing or corrupt native data cannot generate a native report. The original Atlas remains available.
