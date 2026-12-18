# Polar visibility validation · Run 44

## What the comparison can establish

This is a comparison between LUNAR and published terrain models. A time-averaged match can hide wrongly timed shadows. Use the longest outage and an independent observation series alongside a percentage. The commercial or flight performance of an array, battery, antenna or link requires additional hardware and operational evidence.

### Solar illumination at four southern sites

Gläser et al., Table 2, specifies the coordinates, 2 m observer height and hourly 2017–2037 study. Its mean illumination is the mean visible fraction of the solar disc. Solar visibility counts samples with any portion visible. The paper uses an independently processed LOLA terrain model. Our inputs are the shipped LUNAR terrain stack. We evaluated the coordinates as printed, with no search. We used the UTC grid [2017-01-01, 2037-01-01), 175,320 samples, terrain-only shadows, 300 km rays, 0.5° bearings and the existing 15-strip disc calculation. Longest fully dark stretches are numbers of consecutive hourly samples. Endpoint convention, sub-hour contacts and rounding of published coordinates contribute uncertainty. [Gläser et al., methods and Table 2](https://ntrs.nasa.gov/citations/20170007365)

| Site | Mean visible solar disc, LUNAR / paper | Hours with any Sun, % LUNAR / paper | Longest fully dark, h LUNAR / paper |
|---|---:|---:|---:|
| Connecting Ridge C1 · −89.4398°, 222.83° E | 87.63 / 88.0% | 91.95 / 92.1% | 113 / 112 |
| Connecting Ridge C2 · −89.3130°, 245.98° E | 76.63 / 78.1% | 80.59 / 82.0% | 230 / 165 |
| Shackleton · −89.6866°, 197.19° E | 85.22 / 85.5% | 89.46 / 89.4% | 66 / 66 |
| Shackleton · −89.7815°, 204.70° E | 80.53 / 82.1% | 87.54 / 89.8% | 99 / 65 |

The two largest outage differences are +65 h and +34 h. Halving the bearing increment to 0.25° leaves all four durations unchanged and moves any-Sun visibility by less than 0.010 percentage points at each site. This tests angular spacing at two resolutions. Radial sampling, terrain coverage and the vertical datum remain separate. C2 has no covering local patch in the calculation. Both Shackleton points used the same named patch and still have different residuals. Terrain provenance must be checked at the actual limiting bearings before assigning a cause. Typical two-metre examples in LUNAR use a shorter mission window and a different criterion. Their Sun/Earth percentages and blackout cannot be certified by this table.

At C2 the first fully dark hourly sample occurs at 2018-10-12 14:00 UTC, and the first light after the gap at 2018-10-22 04:00 UTC. At ingress the saved skyline bearings spanning the solar disc have limiting terrain about **9.74–9.84 km** away. At first light the corresponding bearings put it at **172.04–173.08 km**. The model also switches from a very close ridge on one neighboring bearing just before ingress. The original hourly UTC, bearing, solar elevation and radius, visible fraction, and each skyline knot's limiting distance are in polar-illumination.json for all four sites. The paper reports the maximum duration; it does not identify these timestamps as its longest event. The matched-native check needs both the near and the far horizon, and may need to compare competing dark intervals.

### Earth visibility across the frozen 185 sites

The archived 2016 map measures any fraction of Earth's disc visible. Goddard documents hourly sampling over 18.6 years. The detached label identifies the 60 m product, DE421 mean-Earth frame, 1,737.4 km reference sphere and named LDEM_85S_060M. Its instrument data dates do not establish the epoch of the model. The fixed LUNAR comparison uses 2 m height, a 2024 UTC start and fixed archived hourly vectors. The release-specific observer height and time interval remain unresolved. [NASA Goddard product](https://pgda.gsfc.nasa.gov/products/69) · [Original PDS label](https://imbrium.mit.edu/EXTRAS/ILLUMINATION/IMG/AVGVISIB_85S_060M_201608_EARTH.LBL)

At the retained coordinates the browser exceeds both gates, RMS 3.1344 pp against 3 pp and bias +1.0338 pp against ±1 pp. Points 10 and 147 account for 56.6% of the squared error. We downloaded the original 51,166,728-byte IMG, verified its SHA-256, and decoded its signed little-endian full-resolution samples, scaled by 0.00004. All 185 central values agree with the frozen reference. For each site we evaluated the same one-pixel neighborhood, keeping axes and coordinates fixed.

| Point | Browser visibility | Reference centre | Minimum to maximum of the 3 × 3 reference pixels |
|---|---:|---:|---:|
| 10 | 28.534% | 5.568% | 5.568–32.008% |
| 147 | 28.395% | 6.004% | 0–32.824% |

The median local span across all sites is 0.444 pp. A shared displacement of one row north improves RMS to 2.7754 pp but bias remains +1.0286 pp. None of the eight uniform neighboring displacements meets both limits. The reference varies enough locally to make terrain registration and resolution high priorities. The diagnostic does not show that either location is wrong. The selected predictors, reference pixels and acceptance thresholds remain fixed.

### What was numerically verified

All five freshly delivered NAIF files matched the pinned kernel hashes. The regenerated table matches every byte of the complete shipped table over their common 105,193 timestamps and all eight channels. The same builder has optional start/end years for external comparisons; its default dates remain 2024–2036. This verifies repeatability of the shipped Moon-centred LT+S calculation and its stored values. Separate site-observer and independent pointing checks are still needed for physical accuracy. The historical 18.6-year holdout binary was not reconstructed by the overlapping-table check. [NAIF frame definition](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/fk/satellites/moon_de440_250416.tf)

The historic one-micrometre projection test remains red. In an isolated replay of the seven original projected controls, PROJ inverse followed by PROJ forward reproduces the 1.71 μm residual at (30 m, −30 m). Keeping the same forward transform and using the spherical analytic inverse gives a maximum under 0.001 μm across the seven. This localizes the numerical discrepancy to the inverse-coordinate path on these controls. It cannot resolve physical misregistration of different terrain releases.

## Evidence needed before claiming scientific validation

| Priority | Question and independent evidence | Experiment and decision |
|---|---|---|
| 1 · C2 longest darkness | Which terrain sets the sunrise and sunset bounding the 230-hour event? Use the UTC interval in polar-illumination.json, a georeferenced native LOLA raster and its quality/mask layer. | Extract the two solar bearings. Record the actual height provider and distance along each ray. Compare native and shipped horizons at identical coordinates, coverage, eye height and range. Check boundary times at finer cadence. Repeat the same method at C1 as a control. Reject a terrain attribution if the signed horizon differences do not account for the direction and duration of the shift. |
| 1 · Earth visibility | Match the map's original terrain release, its vertical datum, observer height, epoch and frame. | Compare the original grid with an independent PDS/GDAL pixel interpretation and control locations; retain every frozen pixel. Rebuild and compare near- and far-field horizon profiles, then retry all 185 samples at fixed predeclared thresholds. A newer terrain release is a sensitivity experiment. |
| 2 · Independent optical check | Use LROC WAC observations for surface illumination at fixed sites and dates. The 100 m southern product uses 2010–11 imaging, substitute observations and time weighting. | Preselect terrain classes and pixels before scoring. Use surface height, observation footprints, acquisition times, coverage and detector illumination definition. Compare observed lit/dark states and transition brackets, publish a confusion matrix including ambiguous/no-data cases. Account for scattered light and map interpolation. Do not substitute a 20-year two-metre average. [LROC WAC product and processing notes](https://data.lroc.im-ldi.com/lroc/view_rdr/WAC_POLE_ILL_TWI_SOUTH) |
| 2 · Sky pointing and event timing | A second solver or JPL Horizons site-observer calculation at matched dates, frame, correction, radii and origin. | Keep sky-only direction errors separate from terrain occlusion. Compare signed altitude/azimuth or angular vector error at grid points and between them, then bracket terrain and eclipse transitions at held-out sites. Guard azimuth at the pole/zenith and use precise UTC–ET conversion. [Horizons API](https://ssd-api.jpl.nasa.gov/doc/horizons.html) |
| 3 · Engineering consequences | Independent load, array and battery assumptions, station geometry and radio constraints for a specified system. | Carry measured timing/terrain sensitivity through storage and contact estimates. Treat any visible Earth as a geometry screen. Check station acquisition/link margin separately. [NASA Goddard Earth-visibility definition](https://pgda.gsfc.nasa.gov/products/69) |

## Reproduction

From the reviewed checkout root with compatible Node/npm and Python science dependencies installed. Copy development/ for the retained fixtures. Use an empty local folder named validation-inputs for these commands.

```powershell
New-Item -ItemType Directory -Force validation-inputs | Out-Null
python engine/scripts/download_kernels.py
python engine/scripts/build_browser_ephemeris.py --kernels engine/data/kernels --output validation-inputs/polar --start-year 2017 --end-year 2037
python development/evidence/run44/verify_ephemeris.py validation-inputs/polar --out validation-inputs/kernel-overlap.json
$env:LUNAR_POLAR_EPHEM = (Resolve-Path validation-inputs/polar).Path
$env:LUNAR_POLAR_OUTPUT = Join-Path (Resolve-Path validation-inputs).Path 'polar-default.json'
npm test --prefix frontend -- polarIllumination.audit.test.ts
$env:LUNAR_POLAR_HALF_STEP = '1'
$env:LUNAR_POLAR_OUTPUT = Join-Path (Resolve-Path validation-inputs).Path 'polar-half-step.json'
npm test --prefix frontend -- polarIllumination.audit.test.ts
Remove-Item Env:LUNAR_POLAR_EPHEM,Env:LUNAR_POLAR_OUTPUT,Env:LUNAR_POLAR_HALF_STEP
$env:LUNAR_HOLDOUT = '1'
$env:LUNAR_HOLDOUT_OUT = Join-Path (Resolve-Path validation-inputs).Path 'earth-report.json'
npm test --prefix frontend -- holdout.audit.test.ts
Remove-Item Env:LUNAR_HOLDOUT,Env:LUNAR_HOLDOUT_OUT
python tools/check_earth_holdout.py --report validation-inputs/earth-report.json --out validation-inputs/earth-gate.json
curl.exe -fL https://imbrium.mit.edu/EXTRAS/ILLUMINATION/IMG/AVGVISIB_85S_060M_201608_EARTH.IMG -o validation-inputs/earth.img
python tools/earth_reference_neighborhood.py validation-inputs/earth.img --report validation-inputs/earth-report.json --out validation-inputs/earth-neighborhood.json
python development/evidence/run44/compare_projection.py
```

The Earth gate returns 2 for a completed comparison outside limits, 1 on invalid input, 0 on agreement. The projection replay writes projection-paths.json beside the script. Run logs, kernel hashes, both solar results, full Earth rows and the native projection comparison accompany this report. Raw kernel files, the IMG and the regenerated science-only sky table are reproducible inputs and are omitted from the review package.
