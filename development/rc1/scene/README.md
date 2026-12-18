# Camera, reticles and celestial bearings

## What changed

- A camera flight follows a spherical arc and rotates a transported camera frame. A tilt adjustment follows the Moon’s changing angular size on ascent and descent. A new Globe request also fits the short axis in portrait. A wheel or pointer gesture during flight returns manual control and anchors the orbit to the central terrain hit where one is available. A late terrain tile updates an anchored view without restarting the flight or taking over a manual pan.
- On the globe, pointer rays query the elevation field if available. A camera above a depression can lie inside the reference sphere. In a synthetic depression 3.5 km deep, a nadir pick from 1 km above ground now gives 1 km. The bare sphere would give 3,472.3 km on the opposite side.
- Observer reticles remain a constant size in screen pixels. Their display depth moves towards the eye along the same ray to keep the lower half legible on inclined surfaces. Foreground terrain takes priority over far-side markers. This UI offset never changes the observer elevation used in calculations.
- Celestial markers and the bearing labels share the direction from camera to body. A body at Cartesian position **B** and an eye at **C** in Moon-centred kilometres give **u** = (**B** − **C**) / |**B** − **C**|. The renderer places the artwork at **C** + d **u**, using a convenient draw distance d within the clip planes. Previously it shortened the Moon-centred body vector before subtracting **C**, introducing artificial parallax.

## Numerical regression

Using the shipped hourly table at 2026-12-16 13:00 UTC and a test eye at −89.4399° latitude, 222.8524° east and 1,960 m above the reference sphere, the former 19,000 km Sun and 13,000 km Earth placements shifted the centres by 5.23724° and 7.40256° respectively relative to the projected table directions. The new centre directions agree with the existing `skyAt` elevation and azimuth values at that same eye to nine decimal places in the numerical test. The eye height is a test input. These are two calculations with the same table, so the numbers measure internal agreement only. See `frontend/src/scene/skyProjection.test.ts` and `frontend/public/data/ephem/ephem.json` for the sample, frame and source [NAIF kernels](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/).

The camera can move away from an observer. The site panel and timeline continue to evaluate the fixed observer, while the 3D sky and arrows follow the camera. The Sun and Earth discs remain enlarged for visibility. Read the calculated site timeline for occultations and clearance. None of these changes modifies physical radii, ephemerides, masks, or the science model. Display shading, enlarged discs and marker depth do not provide independent scientific validation. Terrain sampling, mesh detail and grazing views can still affect visible occlusion. With no elevation available, picking falls back to the sphere.

## Reproduce from the repository root

With frontend dependencies installed, run the following commands.

```sh
npm --prefix frontend run test -- src/scene/
frontend/node_modules/.bin/tsc -p frontend/tsconfig.app.json --noEmit --pretty false
```

On 2026-12-16 all 19 tests in four scene files passed and the TypeScript command exited successfully. Tests exercise polar transport, oblique flights, portrait framing, missing heights, elevated and depressed terrain, marker geometry and pick order, offscreen labels, the shipped ephemeris sample and synthetic sky positions.

The optional source-tree check needs Python with Playwright and Chromium. Use `--chromium` to specify an installed executable or omit it to use Playwright’s Chromium installation.

```sh
python development/rc1/scene/check_scene.py --output scene-check
```

The script starts a temporary loopback Vite server, writes screenshots and a camera trace, and stops the server. It uses Vite development modules to inspect the renderer. The distributed viewer does not need this procedure. Chromium 158.0.8127.0 with SwiftShader at 1160 × 760 and low detail passed the south pole → Globe → Connecting Ridge → Surface → wheel-interrupted Globe → Surface → click marker sequence. `scene.json` records one pin after the click, the interrupted flight short of arrival with manual controls restored, and no page or console errors. Three.js issued deprecation warnings. The precise interruption point varies with frame time. This test covers the development renderer. Device GPUs, touch handling and other browser implementations were outside this test.
