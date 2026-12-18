# Connecting Ridge · what splits a 230-hour shadow?

**16 December 2026 · Numerical sensitivity test.** A single local terrain substitution splits the longest modeled C2 outage, with the sky, observer height, coordinates and browser algorithms fixed. The published maximum has no event date, so similar durations cannot establish matching shadow times. The replacement tile exists only in this experiment. The released app retains its original result.

## The controlled comparison

The production TypeScript terrain, horizon, ephemeris and solar-disc modules ran headlessly for 175,320 hourly UTC samples from 2017-01-01 up to 2037-01-01. Each observer sits 2 m above its own terrain. Rays extend to 300 km at 0.5° bearing spacing. Partial light counts as visible. We excluded Earth eclipses as in [Run 44](../../evidence/run44/VALIDATION.md). The paired trial inserts a native 512 × 512 NASA PGDA 20 m Float32 tile, aligned to its source grid and centred to within half a pixel on each axis. It has first priority over the same terrain stack. C1 normally has a prepared local patch. C2 normally falls on the 80 m regional grid.

| Site and input | Mean visible disc | Any Sun | Longest fully dark interval, sampled hours |
|---|---:|---:|---:|
| C1 · Gläser et al. Table 2 | 88.0% | 92.1% | 112 |
| C1 · released | 87.63% | 91.95% | 113 |
| C1 · test tile | 87.73% | 91.94% | 113 |
| C2 · Gläser et al. Table 2 | 78.1% | 82.0% | 165 |
| C2 · released | 76.63% | 80.59% | 230 |
| C2 · test tile | 78.10% | 82.06% | 164 |

C1 is −89.4398°, 222.83° E. C2 is −89.3130°, 245.98° E. Heights are relative to a 1,737,400 m sphere. Timing uses the DE440 lunar orientation in the DE421-aligned mean-Earth frame, LT+S. NumPy recomputation from both pairs of saved skylines agrees with the browser within 0.00000001 percentage point and exactly in integer hours.

### Where the result changes

On 2018-10-19 at 14:00 UTC the solar centre was at azimuth 171.477°, elevation −2.241°, with angular radius 0.267°. At the 171.5° knot, the original horizon was −1.016° at 60 m. The test tile raises the estimated ground at the observer from 1,689.024 to 1,692.694 m and changes the nearby slopes. A ridge at 119.12 km now sets the horizon at −2.145°. The visible fraction rises from zero to 28.75%. The limiting distances near the original ingress and egress remain approximately 9.8 and 173 km. **The decisive change occurs inside the gap.**

Eight hourly samples on October 19 show partial light, equivalent to a sum of 1.91 full-disc hours. This is a geometric integral only. A battery or panel analysis would require incidence angles, conversion efficiency, storage and load. Five-minute sampling with direct NAIF site calls gives these brackets, expressed as first dark to first lit sample in UTC.

| C2 | First dark sample | First light sample |
|---|---|---|
| Released | Oct 12 13:40 | Oct 22 03:15 |
| Trial, first segment | Oct 12 13:50 | Oct 19 09:45 |
| Trial, second segment | Oct 19 17:10 | Oct 22 03:15 |

The five-minute grid resolves a 7 h 25 min break. Using either 15 or 101 strips and either direct site SPICE or interpolated table vectors yields the same sampled contacts. We checked each original longest event plus four hours on either side, 1,453 epochs for C1 and 2,857 for C2 per terrain. The maximum angular difference stayed below 0.055 arcsecond. Both paths use the same five kernels. This checks interpolation and observer treatment over those intervals, without an independent absolute pointing reference.

### Why a near match still needs testing

For each trial tile we also evaluated **all four** adjacent one-pixel offsets with its footprint fixed. These checks were separate from the published coordinates.

| Maximum dark hours | −20 m X | +20 m X | −20 m Y | +20 m Y |
|---|---:|---:|---:|---:|
| C1 | 110 | 146 | 205 | 114 |
| C2 | 164 | 170 | 230 | 165 |

Axes refer to the map projection. A one-pixel move can restore the long C2 gap. The four 20 m cells interpolated at C2 contain 2, 1, 1 and 1 LOLA spots. At the old 60 m obstruction, counts are 1, 1, 0 and 0 and the product height errors span 0.215–0.366 m. This is incomplete direct sampling. The errors do not give an outage confidence interval. Raw spot counts, heights and errors are in `adjusted20Stencils` in scan order.

An independent Python ray calculation used native elevations with a common radial grid, 10 m spacing through 11 km then 30 m to 300 km, repeated at 5 and 15 m. The local substitution changes ground and terrain together. The 80 m PGDA map hands off to PDS 60 m beyond its square. Entries give the base and refined maximum durations in hours.

| Local / far field | C1 | C2 |
|---|---:|---:|
| PDS 60 / PDS 60 | 205 / 205 | 230 / 230 |
| PDS 20 / PDS 60 | 268 / 268 | 165 / 165 |
| PGDA 80 / PGDA 80 | 210 / 214 | 242 / 242 |
| PGDA 20 / PGDA 80 | 113 / 113 | 164 / 164 |

PDS 20 m happens to match the C2 duration exactly in March 2030 while missing C1 badly. With PGDA 20 m multiple events tie at 164 h. Map processing, interpolation, coverage and near-field relief all matter. The comparisons share LOLA observations and neither certify a site nor resolve the frozen Earth-visibility discrepancies. The next test should compare prespecified observed shadow transitions against both maps at independently registered coordinates, with matched footprint and height. Test patch seams before changing runtime data.

## Reproduce

[comparison.json](comparison.json) retains event rankings, timing checks, quality cells, inputs and profile hashes. [browser.json](browser.json) contains both original and trial 720-bearing skylines. Its `stats` arrays give mean disc percent, any-Sun percent, then longest sampled dark hours. [ranges](ranges/) contains window geometry and SHA-256 receipts for the individual HTTP ranges and decoded windows. Raw scientific inputs are omitted.

Run `python development/rc1/science/verify.py` from the source root for four offline consistency checks using only the saved receipts and Python 3.11+. To repeat the numerical experiment use a clean scratch directory, network access, about 1 GiB free and the full source checkout with its frontend dependencies. Tested with Node 24.24, Python 3.12.16, NumPy 2.3.5, SciPy 1.17.0, Rasterio 1.5.2 and SpiceyPy 8.4.0. These dependencies are solely for developers reproducing the analysis.

```sh
npm ci --prefix frontend
python development/rc1/science/check_numerics.py
python development/rc1/science/fetch_windows.py validation-inputs --whole-files
python engine/scripts/build_browser_ephemeris.py --kernels validation-inputs --output validation-inputs --start-year 2017 --end-year 2037
node development/rc1/science/extract_skyline.mjs validation-inputs --adjusted
python development/rc1/science/compare.py validation-inputs validation-inputs/receipt.json --adjusted
```

The input helper checks cached files against the receipts. We downloaded the full products separately, used the range reader for all three windows, and exercised the combined helper with those cached inputs. For a new run, compare scientific values with the saved receipt. Exact floating point representations may differ across platforms.

After the RC1 patch rebuild we repeated extraction and comparison. Both JSON receipts matched the pre-rebuild results byte for byte. All four receipt checks and three numerical controls passed, including a flat horizon across the azimuth seam, dark boundary samples and rejection of an incomplete contact window.

## Source register additions and verification

- [Illumination conditions at the lunar poles · Implications for future exploration](https://ntrs.nasa.gov/citations/20170007365), P. Gläser, J. Oberst, G. A. Neumann, E. Mazarico, E. J. Speyerer and M. S. Robinson, manuscript 2017, journal issue 2018, [DOI](https://doi.org/10.1016/j.pss.2017.07.006). Checked methods and Table 2 in the primary manuscript. Source of targets, observation height and study window. Its independently processed 20 m terrain differs from both alternatives.
- [A New View of the Lunar South Pole from LOLA](https://pgda.gsfc.nasa.gov/products/90), Michael Kenneth Barker, NASA GSFC, rolling product, publication date unstated. Checked projection and LDEM, LDEC, ERR definitions. Read native elevation, spot-count and height-error windows and verified the 80 m raster digest.
- [LDEM 87.5° S 20 m](https://imbrium.mit.edu/DATA/LOLA_GDR/POLAR/IMG/LDEM_875S_20M.LBL) and [LDEM 75° S 60 m](https://imbrium.mit.edu/DATA/LOLA_GDR/POLAR/IMG/LDEM_75S_60M.LBL), David E. Smith, LRO LOLA team, NASA GSFC, v2.0, 15 June 2017. Read both labels and full IMG products. Verified projection, sampling, reference radius and elevation scaling for the independent ray controls.
- [SPK constant position observer state](https://naif.jpl.nasa.gov/pub/naif/toolkit_docs/C/cspice/spkcpo_c.html), NAIF/JPL, CSPICE header v1.0.2, 5 August 2021. Checked observer specification and correction convention. Evaluated station vectors in MOON_ME_DE440_ME421 with the five pinned [NAIF kernels](https://naif.jpl.nasa.gov/pub/naif/generic_kernels/). Sky table matches the complete [Run 44 digest](../../evidence/run44/polar-illumination.json).
