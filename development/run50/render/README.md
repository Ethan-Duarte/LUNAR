# Run 50 · Local terrain in the 3D viewer

Open the [loopback viewer](../../../tools/lola_tiles/README.md) with `?lola=1`. In Observe enter 10° latitude and 180° east, choose **Place an observer** and then **Surface**. The footer shows tile progress and the displayed source grid. This location also has an offline demonstration. Use 15° N, 180° E to test live-only coverage. The globe and standalone file viewer retain their bundled DEM. A portable archive can opt in on localhost. The tile reader makes no requests from a file URL.

## What changes

- In the site and surface views the active observer receives a 257 × 257 display field at 120 m spacing. A complete 32, 64, 128 or 256 pixels/degree level replaces its predecessor. Four requests can be in flight, 64 tiles can be cached and a level can request at most 48 tiles. A pole can exceed this budget. Failed or incomplete levels leave the last complete surface or bundled terrain in place. Changing sites cancels pending requests. Reload after changing source files.
- The viewer uses the [LDEM_256 contract](../../../tools/lola_tiles/pyramid.py). It checks the declared grid, frame, origin, encoding, scale, dimensions and byte count. Exported tiles require a matching SHA-256 in the manifest and browser WebCrypto. The loopback server checks its own source data. The tile reader interpolates signed half-metre samples across the shared gutters with wrapped longitude and clamped latitude.
- The camera, 3D marker, pick surface and local shader share the same projected display field. Full detail occupies the central ±8 km square and tapers to the globe mesh by ±13 km. The source grid spacing is angular. The 120 m display spacing does not imply 120 m measurement accuracy or uniformly dense laser coverage.
- Bundled polar and mission charts take precedence, with a conservative overlap buffer near their edges. Base planning, historical mission scenes and the flat map do not stream this field. The numerical observation series, project files, observer elevations, default horizon and planner retain their own unblended inputs. Away from regional charts, the default 16 pixels/degree DEM has roughly 1.90 km spacing at the equator. Local visual shadows can differ from the study timeline. Never read a duration off the shading.
- [Geometry](../../../frontend/src/scene/globeJoin.ts) now fits patch rims to displaced globe triangles. The natural light response also fades to the globe’s normal stencil at the boundary. Other display layers retain their own meanings.

## How closely do the surfaces meet?

The [independent raycast test](../../../frontend/src/scene/globeJoin.real.test.ts) intersects Three.js geometry along the actual square cut, 64 directions per side. It uses the bundled DEM, the low-detail 384 × 192 globe, 384 divisions on each unfocused chart, and half-float texture values. The former rim is reconstructed using the previous DEM-only boundary rule. Values below are absolute differences in radial position in metres. The percentiles use nearest ranks.

| Bundled chart | Former p95 | Run 50 p95 | Run 50 maximum |
|---|---:|---:|---:|
| Apollo 11 | 280.181 | 0.067 | 0.632 |
| Surveyor 7 | 1261.405 | 0.079 | 8.538 |
| Chang’e 4 | 1448.934 | 0.072 | 2.652 |

These checks bound the modeled display discrepancy only at the 768 sampled directions. Remaining peaks occur where interpolated meshes diverge. Different camera focus, globe settings, GPU precision or other sites can yield different results. No lunar elevation accuracy, horizon accuracy or shadow percentage follows from a close mesh fit.

## Repeat the checks

From `frontend`, after installing project dependencies, run the following. The [transcript](checks.log) records 34 passing tests including registration, checksum failures, interrupted requests, fallback, polar priority, projection and prior rendering regressions. Three's CommonJS deprecation warning came from the test harness.

```sh
npx vitest run --maxWorkers=2 src/scene/globeJoin.real.test.ts src/scene/useLolaSurface.ui.test.tsx src/scene/lolaTiles.test.ts src/scene/lolaSurface.test.ts src/lunar/historicalLighting.test.ts src/lunar/meshFocus.test.ts src/scene/pickRay.test.ts src/scene/markers.test.ts src/lunar/portable.ui.test.tsx --disableConsoleIntercept
npx tsc -p tsconfig.app.json --noEmit
```
