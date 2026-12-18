# Field Atlas 2.0 RC1 · Run 45 verification · 16 December 2026

The reference portable archive is 113,997,752 bytes. SHA-256 is **beb2b8534e3e812d89e083125776dff65e79866da81eba51c540699440d24d25**. Rebuilding may change ZIP timestamps and bundle bytes. The input digests and functional checks are the reproducibility targets. See [tests](tests) for receipts.

## Local file acceptance

Playwright extracted the ZIP to fresh directories with spaces and opened the local HTML using file URLs. There was no web server for the viewer. All three runs recorded **zero external requests and zero console, page or request failures**. The machine was a Linux test host. The browser time zone was America/New_York. Simulation controls remained in UTC.

| Browser | Environment | Checks |
|---|---|---|
| Chromium 158.0.8127.0 | Offline browser context, WebGL via software rendering at low quality | 3D canvas, observer, study and illustrated landing site passed. |
| Firefox 153.0 | Offline browser context without WebGL | 2D fallback, observer, study and mission information passed. In a separate test a map click within a pixel of the 45° N, 90° E target saved 45.44° N, 90.10° E. |
| WebKit 26.5 | WebGL, HTTP and HTTPS blocked by interception | 3D canvas, observer, study and landing site passed. Playwright's offline toggle on this engine blocks local HTML itself, so this run used interception. |

All three selected Connecting Ridge, loaded the measured local grid, changed the height comparison, displayed Earth, scrubbed the Sun track, saved and reopened an observer project, hid and restored controls, accessed a saved science example, and waited for site-finder results. The pin export included the study start, selection and 1,958.604 m terrain height. All evaluated and exported a two-facility case with 720 hourly generation and communication samples and 721 state-of-charge boundaries. Reopening the base project correctly invalidated the live result. Each then opened Apollo 11.

Nine Chromium viewport checks with WebGL disabled passed from 320 × 660 through 1600 × 900, including a short 851 × 520 case. Visual review covered representative 3D and fallback screenshots. Native Windows, physical GPUs, Safari, mobile touch interaction and enterprise local-file restrictions remain untested. High-detail software rendering under load was slow or unstable in early tests. Use the 2D option on limited machines. There is no general guarantee that every browser permits local scripts.

## Build and automated checks

- Node.js 24.24.0, npm 11.21.3, Python 3.12.16. Standard build and portable build passed with chunk-size warnings. The served launcher's HTTP self-test passed. The portable ZIP passed CRC, duplicate-name and 100 decoded binary or JSON input comparisons against the original assets. It contains 130 files.
- Frontend 414 tests passed, 11 opt-in skips. Lint reported 78 warnings, including hooks and Fast Refresh. Test tooling also emitted Three.js CommonJS deprecation warnings. Engine 125 tests passed with 18 warnings. Tools 60 tests plus 32 subtests passed with one warning. Four science receipt checks passed.
- [Scene](scene/README.md) records independent camera and interaction tests. The corrected marker calculation agrees with the same observer model. External absolute sky accuracy requires a separate check.
- [Independent controls](independence/README.md) include the original 185-site Earth comparison. Its **scientific threshold still fails**, regardless of passing software checks. [C2](science/README.md) records the controlled solar experiment and uncertainty. [Terrain](terrain/README.md) and [catalogue](catalog/README.md) record input checks and limitations.

## Reproduce from a restored tree

Use START_HERE.md at the source root to install and build. Python test dependencies include the engine and data requirements, pytest and Playwright with the chosen browsers installed. Local Playwright installations may need an explicit Chromium path. In the engine directory run `python -m pytest -q tests`. The following commands run from the project root.

```sh
npm test --prefix frontend
npm run lint --prefix frontend
npm run build --prefix frontend
python run_atlas.py --self-test
python -m pytest tools -q
python development/rc1/science/verify.py
python tools/package_portable.py
python tools/verify_portable.py
python tools/check_portable.py --output check-chrome --browser chromium --software-gl --require-3d
python tools/check_portable.py --output check-firefox --browser firefox
python tools/check_portable.py --output check-webkit --browser webkit
python -m zipfile -e LUNAR-Portable.zip test-extraction
python development/rc1/design/check_layout.py test-extraction/LUNAR/index.html
python development/rc1/design/check_map.py test-extraction/LUNAR/index.html
```

Browser tests write screenshots and project JSON to the specified output folders. Only the release receipts accompany the source. The online links in evidence and the optional Python engine are outside the offline browser acceptance test.
