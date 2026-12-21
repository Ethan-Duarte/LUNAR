# Run 57 | GitHub terrain and browser checks

21 December 2026 · [Windows setup and publication](../../GITHUB_RUN57.md) · [Run 57 methods](../run57/README.md)

## What changed

The Pages build selects one terrain identity for the globe, local surface, visibility worker and base planner at compile time. It uses a same-origin, immutable file layout. Requests never need credentials. The full viewer keeps its separate 256 px/° profile. The camera, WAC imagery, Apollo controls, solar and Earth ephemerides, time model and screening rules are inherited from Run 57. Only the global elevation product and quantities derived from it change. The planner samples a one-grid-step spacing for slope and records the new product and dimensions. Recalculate studies on the intended release before comparing results.

David E. Smith and the LRO LOLA team, NASA Goddard Space Flight Center, **LDEM_64 V3.1**, 15 March 2019. [PDS label](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/cylindrical/img/ldem_64.lbl) · [local label](LDEM_64.LBL) · [download receipt with hashes](receipt.json). The IMG and detached label passed the PDS archive checksum check. Stored elevations use signed little-endian 16-bit DN × 0.5 m relative to 1737.4 km. The raster is north-first, east-positive, in the Mean Earth/Polar Axis of DE421 frame. Data are pixel-centered. The final half cell at each pole interpolates to the mean of the nearest ring. Read the label limitations before interpreting relief. Coarse sampling and source artifacts limit local studies.

At 64 px/° the display and analysis share 1,035 native blocks of 512 samples plus a one-cell border, wrapping longitude and padding the last latitude band. At 32 px/° the display uses rounded 2 × 2 means. The existing 16 px/° overview remains. The 648 extrema blocks support conservative culling per 1/16° bin. Minima and maxima use all four-by-four native samples and a border on each side. The 1,200 WAC images remain separate. Runtime hash checks verify bytes against the release index. The build checks the complete 2,958-file dataset before packaging.

## Evidence

- Node 24, Linux. Default and Pages builds passed. The final unconfigured Pages site contained 3,154 files totaling 908,965,852 bytes with a 25,349,431-byte largest file. Both stable and shared-preview paths opened under a project subpath locally. Workflow execution on GitHub and the destination hostname are owner checks.
- Frontend tests passed 513 with 11 skipped. One existing terrain test exceeded its 5-second timeout during simultaneous software WebGL jobs. A full rerun under the original timeout passed. Lint exited successfully with 111 warnings. Added tests for notice URL handling, export types, the real seam, block boundaries, caps and native/display agreement.
- Playwright, Chromium 158 with SwiftShader. Checked configured and unconfigured notices, desktop and mobile, Escape, reopened notice, staying on GitHub and reload suppression. The configured test used a fixture and did not navigate to an external site. A fresh final local run at /LUNAR/ recorded 252 successful responses, no browser errors, the native trace and a completed native example base evaluation.
- [Globe](globe.json) retained 64 px/° terrain coverage and active imagery through two drags with new tile requests held. [South pole](pole.json) retained its regional survey through four drags with zero terrain jobs, new file requests or large geometry transfers during the drags. [Tour](journey.json) covered both Apollo scans, the two stations, horizon tilt, overhead reset and Shift-drag. The ruler replay checked dragging, rotation, polygon area, undo, touch, the date line and a polar line. These are sampled regressions on software rendering.
- [Browser export](skyline.json) at 15° N, 180° E, 2 m was checked against all 1,585,440 prescribed samples directly from the original IMG using an unpruned NumPy implementation. [Residuals](numeric.json) show zero change in the maximizing ranges and a maximum elevation difference below 6 × 10⁻¹¹ degrees. This is numerical agreement at one nonpolar site for the same raster and sampled ray model. Real-world sky brightness, surface hazards, power adequacy and operational contact require separate validation.

## Replay

From the source root with Node.js 24, Python 3.12, NumPy, Playwright and a Chromium browser installed. Run tests without parallel rendering if the CPU is constrained. Use --browser with a local Chromium executable if Playwright does not manage it.

~~~powershell
Push-Location frontend
npm.cmd ci
npm.cmd test
npm.cmd run build:pages
Pop-Location
py -3.12 -B development/pages57/browser.py frontend/dist results/pages57
py -3.12 -B development/run57/rotate.py frontend/dist results/pages57/globe.json --quality low --freeze
py -3.12 -B development/run57/rotate.py frontend/dist results/pages57/pole.json --quality low --pole --wheel 42 --inspect
py -3.12 -B development/run57/ruler.py frontend/dist results/pages57/ruler
py -3.12 -B development/run57/journey.py frontend/dist results/pages57/journey
~~~

Pass --link followed by the expected public origin to browser.py only if LUNAR_FULL_URL was set during the build. To repeat the independent numerical test, optionally download the original raster once. These steps are unnecessary for deployment.

~~~powershell
py -3.12 -B development/run46/terrain/fetch_lola.py --ppd 64 --out results/raw
py -3.12 -B development/pages57/check_horizon.py results/raw/64ppd/LDEM_64.IMG results/pages57/export.json
~~~

To regenerate the packed layers into a new directory, point the second path at the viewer folder from the full Run 57 kit containing wac-v1. The packer checks the source and round-trips the encodings. Compare index hashes with frontend/src/world/identity.ts and review any differences. The build manifest in tools/pages-files.json covers compressed files too. Compressor versions can affect encoded checksums.

~~~powershell
$viewer = Read-Host 'Run 57 viewer folder containing wac-v1'
py -3.12 -B tools/make_pages_data.py results/raw "$viewer" results/rebuilt-pages
~~~
