# Field Atlas 2.0 RC1 · 16 December 2026

## Run 51 · 18 December 2026

The worldwide LDEM_256 service uses the original four V4.0 products. In a 12-site comparison with local NumPy, 8,640 sampled horizon maxima agreed to within 6.4 × 10⁻¹⁰ degrees. This checks the browser calculation against the same input grid. The earlier independent Earth and optical discrepancies remain relevant. Grid interpolation, polar inference, finite sampling, terrain spacing and threshold choices still limit interpretation. See [the evidence](development/run51/README.md).

Use the viewer for exploratory site comparisons. Times are UTC. Report the location, observer height, terrain coverage, time range, sampling interval, visibility definition, solar-disc threshold and eclipse handling with results. Camera brightness and studio illumination do not change the numerical results.

## Run 50 · 18 December 2026

The new reference mode compares a 2016 NASA Earth-visibility map against a matched 60 m grid, with archived terrain and an explicitly separate surface-height control. The 2 m comparison meets the original thresholds on 185 sites (RMS 2.274 pp, signed bias +0.647 pp) and misses on 192 additional sites (3.148 pp, +1.052 pp). Surface results meet both aggregate limits, but the map’s original observer height and epoch are unspecified. At the new sites, 44 nearby-horizon cases account for 83.1% of squared error. The app reports this risk. The default planning calculation retains its own terrain chain.

The optical check adds neighbors, camera timing, a dense footprint and a separate contrast diagnostic at Shackleton 2. Contrast agrees with model classifications on 111 of 118 retained November pixels against 77 for the earlier cutoff. It abstains on 32 of 150. Brightness cannot certify direct sunlight. Read the 377-cell report distributed as LUNAR-Validation-Run50.html for definitions, plots and caveats.

The local LDEM_256 reader and two examples enable a separate native horizon comparison. Appearance, camera and level of detail do not enter that calculation. Task suggestions check a sampled engineering model. Neither a clear geometric path nor an Earth-visible interval guarantees service or safe placement.

## Run 49 · 18 December 2026

See the [offline evidence report](docs/LUNAR-Validation-Run49.html) for the completed camera sample, live JPL comparison and terrain spot checks. The camera comparison uses a fitted brightness proxy. The JPL directions use the same LUNAR skyline. Neither establishes the absolute accuracy of long-term shadow percentages. The physical model remains at Run 48.

## What the tests establish

- The independent Earth visibility comparison across 185 sites returns RMS error 3.1344 percentage points and signed mean bias +1.0338 points against the frozen reference. These exceed the original limits of 3 and 1 points. Terrain-based Earth visibility alone cannot establish a radio link.
- With a 2 m observer, hourly sampling in 2017–2037 and eclipses excluded, the released model gives a longest full darkness of 113 hours at C1 and 230 hours at C2. Gläser et al. report 112 and 165 hours. A diagnostic 20 m tile at C2 gives 164 hours, and a 20 m position change can restore 230 hours. The comparison does not identify the same event or certify a site. That experimental tile is excluded from the viewer.
- Terrain resolution and missing cells vary by site. Fallback to a coarser surface is possible. Surface geometry, rendered scenes, site ranking and the simplified power budget cannot establish landing safety or operational readiness.
- See development/rc1/ for methods and sources. The development package holds the machine-readable measurements. Earlier audit documents are historical records.

## Primary references

- [Gläser et al. · Illumination Conditions at the Lunar Poles](https://ntrs.nasa.gov/citations/20170007365)
- [NASA GSFC · Polar terrain products](https://pgda.gsfc.nasa.gov/products/90)
- [JPL NAIF · SPICE](https://naif.jpl.nasa.gov/)


---

## Archived status through Run 44

# Scientific status

## Current verification

Run 44 passed 388 ordinary frontend tests (11 opt-in skips) and 125 engine tests. The rebuilt browser sky table matches all 105,193 shipped records byte-for-byte from the five freshly downloaded, hash-matched NAIF kernels. The 185-point Earth comparison is still outside the registered RMS and bias limits.

Gläser et al., Table 2, gives a twenty-year, two-metre solar-illumination comparison. At Connecting Ridge C1 the model's mean visible disc was 87.63% (published 88.0%) and its longest fully dark interval was 113 h (112 h). At C2 the modeled interval was 230 h (165 h). The two Shackleton results were 66 h (66 h) and 99 h (65 h). Halving angular spacing preserved all four interval lengths. All four coordinates and dates were fixed in advance. These are terrain-model comparisons; the bundled six-month Connecting Ridge example and mission power/contact estimates require separate checks. See the full results and observation protocol in development/evidence/run44/VALIDATION.md. [Gläser et al.](https://ntrs.nasa.gov/citations/20170007365)

- Ephemerides: 105,193 hourly records generated directly from NASA NAIF kernels, with exact kernel hashes. Retained Horizons direction checks pass a 0.02° tolerance; retained skyline fixtures pass 0.001°. Fixture agreement is regression evidence, not independent validation of their producer.
- Global terrain: native 5760×2880 LOLA input downloaded directly from NASA SVS and encoded without spatial downsampling. Source/output hashes: qa/v20/direct_nasa_global_dem.json.
- DSN: 12 station-elevation samples agree with Horizons within the declared 0.05° tolerance. Tables cover 2026-11-01 through 2027-01-01 UTC; no extrapolation or operational scheduling.
- Base: energy accounting, storage, connectivity, RF, eclipse and selected production-worker examples have recorded tests. A selected mast-height repair does not establish engineered cable feasibility.

## Open Earth-map holdout

The independent Python Earth-map holdout remains FAIL: RMS 3.1668 percentage points and bias +1.0433 pp, beyond limits of 3 pp and absolute bias 1 pp. A fresh full browser rerun on 2026-11-27 reproduces RMS 3.1344 pp and bias +1.0338 pp for both archived and native-global terrain variants, retaining all 185 points. The original raster was independently re-downloaded in the same session; all 185 saved reference values match its pixels exactly. This checks input integrity and repeats the agreement failure; it does not establish matching reference simulation epoch, observer height or every frame/model assumption. No acceptance threshold was waived.

Run `LUNAR_HOLDOUT=1 npm test --prefix frontend -- holdout.audit.test.ts` to calculate the browser comparison, then `python tools/check_earth_holdout.py` to enforce its frozen RMS/bias contract. The first command checks execution completeness; its passing test is not scientific acceptance. The second exits 0 for agreement, 2 for a completed comparison outside the limits, or 1 for invalid/incomplete inputs. It checks an existing report rather than calculating new skies. Run 03 evidence and input hashes are in `development/evidence/run03/`.

## Evidence

qa/v19 records the rewrite, retired tests, replacement checks and shader verification. qa/v20 records the contrast patch, direct NASA rebuild and latest frontend checks. engine/reports contains scientific validation reports. qa/SCIENCE_HISTORY.md preserves the prior ledger as historical context. Public evidence files retain detailed benchmark methods and their source references.

Earlier larger test totals included obsolete components and inherited suites subsequently retired/replaced. The smaller release total is not presented as increased coverage. Display changes do not improve scientific resolution or establish scientific superiority.

Run04 adds independent diagnostic skyline/visibility code at two outliers using a
newer primary60 m terrain product (2017), not the missing exact 2016 terrain source.
It changes one site's prediction greatly but does not resolve the other. These
two-point sensitivities are not substituted into the fixed acceptance run. Full
frontend 149 pass/3 skipped, separate diagnostic export 1 pass, and15 combined
Python diagnostic/gate checks pass. Details and limits: development/evidence/run04.

Run05's matched-input near-field comparison (two fixed sites, same production
terrain and 20 m ray grid through 10 km) agrees below 5e-7 degrees. This is numerical
implementation evidence, not full-range or external terrain validation. It also
corrects a Run04 interpretation: the independent disc counter used 6371 km Earth
radius while the browser uses 6378.137 km. New diagnostics record radius explicitly;
with matching radii the remaining two-point differences are below 0.011 pp.
No production constants were changed and the fixed agreement failure remains.

### Run06: provenance and native registration diagnostic
Browser report assumptions are now explicit and software-tested; physics remains
unchanged. GDAL native raster affine transform matches the diagnostic, and seven
selected raw elevation values match. Strict inverse projection check FAILS at
1.7105255523e-6 m against1e-6 m; threshold retained. This check does not establish
external geodetic accuracy, exact old-source identity or full-horizon validation.
Earth-map benchmark FAIL remains unchanged. See development/evidence/run06.

### Run07 Python provenance
Implemented/software-tested metadata, not new scientific validation. The actual
analyze report now records radii and call conventions, input-byte hashes and
sampling/time choices. Seven new tests use fake astronomy/kernel files, and full
Python75 tests pass. Real SPICE kernels/independent pointing not run here. No
physical model or constant changed. Python/browser observer treatment and radii
remain different; metadata makes them visible, not reconciled. Frozen holdout and
Run06 strict projection failures remain. No new GPU or mission acceptance claim.

### Run08 declaration diagnostic
Implemented/software-tested, not new numerical/scientific validation.32 diagnostic
regressions and9 actual worker integration tests pass. Demonstration compares a
fresh real browser worker report with a Python metadata factory using injected
unknown astronomy; it does not measure cross-engine accuracy. The4 differences
and7 unknowns are expected fixture declarations. Even browser self-comparison
keeps terrain identity/frame locus unknown and does not pass full compatibility.
Physical models and old acceptance failures remain unchanged. Real SPICE, UI/GPU,
full Python engine/frontend/build checks were not rerun here.

### Run09 scoped real-SPICE frame check
Numerically checked the exact primary FK whose hash matches bundled metadata:
direct MOON_ME(31001) ->MOON_ME_DE440_ME421(31009) identity and4 PXFORM results
have max absolute matrix error0 (fixed tolerance1e-15). Wrong-frame control fails.
41 diagnostic software tests pass. This is a limited kernel/frame validation,
not validation of site visibility, absolute orientation, trajectory coverage or
ephemeris provenance of legacy binaries. Production physics/comparator unchanged.
Old Earth-map and strict projection failures remain. Full application suites,
GPU and real astronomical sky calculations not rerun.

### Run10 runtime input traceability
Implemented/software-tested browser fingerprints, not new scientific validation.
177 frontend tests pass/4 optional skip, build passes,33 numeric/comparison tests
pass. Actual Connecting Ridge report equalsRun08 in every field except new
fingerprint metadata. Full input hash binds supplied decoded arrays/grid/order,
not original-file authenticity, absolute lunar reference frame or visibility
accuracy. Nonfinite counts are array counts, not sampled-ray coverage or confidence.
Python identity remains unimplemented. No physical calculation/source/threshold
changed; existing Earth-map/projection failures remain. GPU/full Python/SPICE
checks were not newly run.

## Run11 — Python runtime terrain identity

Actual analyze reports add site.study.terrainInputIdentity. Float64 precision-stack
content/registration/order are fingerprinted separately from browser Float32 input
protocol. Different protocols compare as INCOMPARABLE, never proof of physical
terrain mismatch. Original source/frame/coverage/uncertainty remain separate.
Full Python engine91 pass; comparison/numeric34 pass; synthetic entire response
unchanged except identity when hashing fails. See development/evidence/run11/ for
logs, report, paired comparisons and protocol contract. No new physical model or
scientific validation. Earth-map and strict projection failures retained. Frontend
177/4 and build PASS are historical Run10 evidence, not rerun this session.

Reproduce from engine with chosen requirements environment: `python -m pytest -q`.
From repository root: `python -m unittest tools.test_model_assumption_comparison
tools.test_earth_holdout_contract tools.test_polar_horizon_diagnostic
tools.test_outlier_visibility_diagnostic tools.test_matched_horizon -v` (one line).
Expected91 and34 passes respectively. New identity fixtures require no kernels or
NASA DEM downloads. Real ephemerides/GPU/independent accuracy not checked here.

## Run12 — read-only terrain evidence UI

BasePlanner displays recorded terrain identity/grid details with original source,
absolute source frame, ray coverage and uncertainty explicitly separate. Baseline
comparison distinguishes unknown/different/incomparable protocols. Physical model
unchanged; no scientific-validation badge. Five new component cases plus extended
planner workflow; full frontend182 pass/4 optional skip, production buildPASS.
Targeted: `npm test --prefix frontend -- terrainEvidence.ui.test.tsx
BasePlanner.ui.test.tsx` (one line). Requires copied development/ fixture records.
Rendered inspection attempted but blocked by missing Chromium executables; M02
retains keyboard, narrow-panel and real-browser appearance checks. No fresh GPU,
Python, real ephemeris or external accuracy check. Run11 Python91/diagnostics34
remain historical. Prior scientific FAILs are not fixed by evidence display.

## Run13 — evaluated scenario evidence export

Complete-project JSON adds studyEvidence.current/.baseline from evaluated reports,
not draft controls. Detached copy includes actual timeGrid, facility inputs,
settings, criteria, horizon parameters and model/source declarations. No terrain
resampling or ET conversion. Ground elevations absent from old report are null;
unknown-schema units unknown. Summary is not full replay/validation/compatibility.
Full frontend187 pass/4optional skip, buildPASS; five helper tests plus extended
BasePlanner export workflow. Fresh worker report exactly equalsRun10 in every
JSON field. See development/evidence/run13/ receipt, actual report and summary.
Targeted `npm test --prefix frontend -- studyEvidence.test.ts
BasePlanner.ui.test.tsx` (one line;16). No visible-layout/numerical-model change,
no new GPU/render/SPICE/external accuracy check. Python91/diagnostics34 historical
Run11. Prior Earth-map and strict projection failures remain open.

## Run14 — controlled cadence experiment

Optional `LUNAR_CADENCE=1 npm test --prefix frontend -- cadence.audit.test.ts`
executes unchanged production worker at5/10/20/60min. Optional env
LUNAR_CADENCE_START changes fixed-window start; default2026-11-14T00:00:00Z.
LUNAR_CADENCE_OUT (relative to frontend test cwd or absolute) preserves full reports
and summary. Run14 executed defaultNov30-day and May14 2027 alternate30-day cases;
all inputs except cadence invariant within each. Context/grid/energy checksPASS.
May required-battery spread0.586352kWh, longest unmet spread35min; all May cases
fail original unmet/reserve tests. No independent accuracy/convergence proof.
Regular frontend187 pass/5optional skip; audit separatelyPASS twice. Only excluded
test/docs changed, buildRun13 and Python91/diagnostics34Run11 remain historical.
No model/UI/threshold change; prior Earth-map and strict projectionFAILs retained.
See development/evidence/run14/CADENCE_REPORT.md for results, limits and NASA source.

## Run15 — diagnostic scan phase and transition brackets

Standalone transitionScan.ts records scan spacing, phase and bracket tolerance,
uses actual Boolean predicate and fails closed on budget/predicate/precision
failure. Does not certify completeness or modify electrical worker metrics/UI.
Six synthetic tests; optional real audit verifies sameRun14 source/model/window
and actual computeSeries endpoint polarities.8scans detect13vs11terrain-Sun
transitions at5vs60min; missed ~15m47s interval has only very weak any-disc light,
not half-disc/power adequacy. Earth2events all cases. Full frontend193/6 and build
PASS; optional audit separatelyPASS. Commands in development/USER_MACHINE_TASKS.md.
Read evidence/run15/TRANSITION_REPORT.md before interpreting bracket precision.
No new Python/GPU/SPICE/independent accuracy validation; prior scientificFAILs open.

## Run16 — explicit illumination and direct-solar semantics

Standalone availabilityPredicates.ts separates anyterrain/halfdisc/effectivehalf/
instantaneous directsolar>=demand, with strict input guards. No battery feasibility
or charging claim. Actual audit reuses computeSeries/panelGeneration unchanged and
matches all8640saved worker generation samples exactly. Weak interval max15s-
sampled3.10W vs1kW demand. Four diagnostic scans retain timing/completeness limits.
Five unit cases; fullfrontend198/7, build and optional auditPASS. Reproduction in
development/USER_MACHINE_TASKS.md. No worker/UI/model/threshold change, no new
Python/GPU/SPICE/external accuracy validation; prior scientificFAILs retained.
NASA2025M2M-30044§6.3.2 informs proposed current-model energy-debt episode analysis;
formalEESD/annual/hardware-rate modeling not implemented.

## Run17 — finite-trace recharge episode diagnostic

Read-only rechargeEpisodes.ts groups sampled full-to-full SOC spans, incomplete
recharge/censored edges and capped deficit separately from unmet energy. Explicit
1e-8kWhtolerance, zero-capacity not-applicable, strict malformed/overflow guards.
No model/worker/UI/threshold change. Six analytical/edge cases+one integration
replaying8saved worker power traces exactly; fullfrontend205/7 and buildPASS.
May5minfirstepisode209h55min,3partial recovery segments,44.08kWhunmet. Not darkness,
endurance, formalEESD, capacity sizing or continuous exact duration. Commands in
USER_MACHINE_TASKS.md; report/context in evidence/run17/. No new Python/GPU/SPICE/
external accuracy validation; prior scientificFAILs and source/frame gaps retained.

## Run18 — report-bound recharge UI and export

BasePlanner includes collapsed Storage recharge episodes panel and additive
rechargeEvidence current/baseline exports. Adapter validates recorded schema/grid/
settings/trace; unavailable metadata stays explicit, no draft fallback. All rows
exported, first12visible. Reports/physical worker remain unchanged. Seven new UI/
adapter cases plus lifecycle/export assertions; fullfrontend212/7,targeted18,
buildPASS. Reproduction in USER_MACHINE_TASKS.md; example in evidence/run18/.
Rendered appearance not inspected: local Chromium/managed executables absent;
M02 updated. No new Python/GPU/SPICE/holdout accuracy validation; priorFAILs remain.
Observed spans/capped deficits/unmet energy are distinct; no formalEESD/capacity
recommendation. Next interaction: safe shared-clock jumps to recorded boundaries.


## Run19 — recorded recharge inspection

Recharge start/end inspection uses validated evaluated metadata. Strict viewer coverage guard rejects unknown/invalid/out-of-range times without mutation; success changes only viewing UTC and pauses playback. Study, camera/site and export preserved. Targeted 23 pass; full frontend 217 pass / 7 optional skips; build pass (existing bundle warning). No fresh rendered/GPU, Python, SPICE or external scientific validation; existing holdout/projection failures remain. See development/evidence/run19/DIAGNOSIS.md.


## Run20 — guarded interval inspection

Readiness and blackout navigation use the shared viewer coverage guard. Reject unknown/out-of-range time without clock/playback/camera change; covered action pauses and requests habitat inspection explicitly. Recharge stays clock-only. Study/baseline/export preserved in two actual-May workflow regressions. Targeted 28 pass; full frontend 219 pass / 7 optional skips; production build pass. No physical model or coverage margin changes, no fresh rendered/GPU/SPICE/scientific acceptance. Earlier Earth-map/projection failures remain. See development/evidence/run20/DIAGNOSIS.md.


## Run21 — ephemeris time-domain receipt

New evaluated reports record inclusive raw table dates and conservative viewer-clock dates separately in ephemerisCoverage; studyEvidence copies this for current/baseline, old missing receipts remain unknown. Metadata arithmetic only, not vector/kernel/scientific validation. Timing function type contracts narrowed without runtime policy change. Six adapter tests plus detached-copy test; real worker/JSON checks extended. Targeted 22 pass; full frontend 226 pass / 7 optional skips; production build pass. No UI/physical-model/margin change. Loader short-table/invalid-metadata admission remains next. Existing Earth-map/projection failures remain. See development/evidence/run21/DIAGNOSIS.md and COVERAGE_AUDIT.md.


## Run22 — ephemeris loader admission

Production loader validates explicit UTC/canonical calendar, finite positive step and integral safe count, representable raw endpoints and non-reversed conservative viewer span, then exact binary bytes before Float32 construction. No margins/interpolation/model change.36newloader cases; existing metadata-pass-through fixture widened to supported span, assertions retained. Targeted51pass; full frontend262pass/7optional skips; build pass. Actual shipped bytes/date limits preserved, sanity not ephemeris accuracy. No fresh UI/GPU/Python/SPICE/holdout validation; Earth-map/projection FAILs remain. Next: binary sample content admission. See development/evidence/run22/DIAGNOSIS.md.


## Run23 — record-content admission

Loader rejects nonfinite eight-channel values, nonpositive distances and zero directions with record/channel detail. No data repair, norm tolerance, interpolation or physical-model change. Targeted60pass; fullfrontend271pass/7optional skips; build pass;3analytical Python audit tests pass. Independent all105193record audit and continuous adjacent linear direction norm minima recorded under development/evidence/run23. No zero segment in these bytes; general custom-table adjacent cancellation remains open. No fresh UI/GPU/engine-SPICE/scientific validation; Earth-map/projection FAILs remain. Next: Advanced evaluated coverage evidence panel.


## Run24 — Advanced coverage evidence

Collapsed Advanced-only coverage panel reads evaluated receipt, checks declaration consistency and displays raw/viewer UTC spans, metadata and unavailable/empty states. No live fallback or store/export/model mutation. Six component cases plus actual-report BasePlanner lifecycle/export/mode regression: targeted21pass, full278pass/7optional skips, build pass. Cloud-browser rendered preview could not access local Vite; authority gate blocked further observation, no visual/GPU claim. M02 extended, no new blocker task. Existing Earth-map/projection failures unchanged. Next: inspect SOC chart before selected recharge-episode overlay. See development/evidence/run24/DIAGNOSIS.md.


## Run25 — recharge episode chart selection

Local report-bound highlight/clear connects recharge evidence to extracted battery chart; exact state indices/UTC/censor caption, selected boundaries/minimum/finalN retained during downsampling, no clock/camera/calculation/export changes. Sub-kWh reserve-line display corrected to common kWh scale, not criterion/model change. Eight new cases plus real-May BasePlanner workflow extended: targeted31pass, full286pass/7optional skips, build pass. DOM receipt under development/evidence/run25; no new rendered/GPU or scientific validation, M02 extended. Existing Earth-map/projection FAILs unchanged. Next: validate selected episode energy budget before UI.


## Run26 — selected episode energy accounting

Pure helper computes supported recorded episode accounting only after exact full SOC/unmet replay. Uses result.loadKW including facility additions, intervals[a,b) and states[a,b], no global loss apportionment or tolerance-clamped closure. Not yet UI/export integrated; physical model unchanged. Eight new tests;8full traces exact,12episode slice checks; full294pass/7optional skips and build pass. Saved May firstepisode begins/ends100kWh but44.084503kWh unmet. Internal numerical evidence only; no fresh UI/GPU/SPICE/scientific validation, Earth-map/projection FAILs remain. Next: compact selected-budget UI. See development/evidence/run26/EVIDENCE_REPORT.md.


## Run27

Run27 software-tested accounting display is not scientific validation, EESD or capacity certification. NASA M2M-30044 §§6.3–6.3.2 freshly read for recharge-history rationale. SavedMay44.08kWh unmet with100→100kWh endpoints is a retained-model result. Historical Earth-map/projection FAILs unchanged; rendered M02 acceptance pending.


## Run28

Run28 software-tested selected JSON receipt is not a replay bundle, formal EESD or independent scientific validation. NASA§6.3.2 fresh source verification supports history/system-input rationale only. Historical Earth-map/projection FAILs unchanged; actual browser/GPU acceptance pending.


## Run29

Run29 chart tests validate display invariants only. Fresh NASA§6.3.2 supports system/history diagnostic rationale; no formal EESD or scientific acceptance. Historical Earth-map/projection FAILs unchanged. Terrain nodata propagation is next inspection target, no policy/source change yet.


## Run30

Run30 synthetic rasterI/O102Python passes do not validate lunar accuracy. Scale/offset omission fixed, invalid values unknown. Native strict projection and Earth-map FAILs retained. Coveragegate.995unchanged; per-ray missing-range diagnostic proposed before policy changes. No fresh SPICE/holdout/GPU checks.


## Run31

Run31 syntheticsoftware coverage diagnostics114Python passes; exactRun30horizon/callback regression in4cases. .9975syntheticcoverage can include localizedgap under unchanged.995gate. No newlunarvalidation, sourceaccuracy claim or thresholdrelaxation; Earth-map/projectionFAILs remain.

## Run38: illumination-metric audit, not site certification

Worker reports now distinguish mean solar-disc fraction from time with any Sun
and record sampled darkness/censoring. Controlled flat/spherical tests plus a
fixed-input0m/2m array-height experiment passed software checks. The prepared
May2027 model at Connecting Ridge gives2m mean62.1074% versus any-Sun75.2546%.
The surface model gives0%; this large contrast requires near-field/grid/source
analysis. It is not an independently reproduced native LOLA result. A0m/0m
co-located-link roundoff issue was separately exposed and left unchanged.
No independent Earth-map, strict projection or mission validation gap is closed.

## Run39 diagnostic result

The prepared-grid0m/2m contrast persists when adding5–15m horizon rays. Removing
only the20m ray increases the surface mean by10.183percentage points. This
sensitivity is numerical evidence about the existing terrain representation,
not native terrain validation or a reason to drop the obstruction. Current20m
control exactly reproducesRun38. Actual source registration/height uncertainty,
Earth-map holdout and strict projection validation gaps remain open. No production
physical model or UI change. Full diagnostic and limits are in evidence/run39.

## Run40 production geometry correction

The exact-coincident link bug is now corrected by an explicit empty-path/local
geometry convention, with known finite terrain and valid mast prerequisites.
It is not a clearance-epsilon relaxation. Seven regressions and exact two-case
prepared-data worker replay check behavior. November retained pilot0m/0m
changes modeled generation from0 to4028.2391764127574kWh solely because the
false disconnection is removed; sky/illumination profiles are identical.2m/2m
power is exactly unchanged. These values are model outputs, not site yields.
Full frontend351pass/10optional skips and buildpass; independent power/accounting
replay passed. No new UI/browser appearance, engine/SPICE or external science
validation. Earth-mapFAIL, frame/source/projection and uncertainty gaps remain.

## Run41 UI implementation, not a new physical result

Recorded array-height/obstruction inspector implemented in Advanced Base with
explicit attribution guard, separate illumination/power/shadow metrics, boundary
censoring, legacy handling and local-link semantics.13new tests;29focused and
364full passed/10optional skips; production build passed. Actual component
visually inspected at960/390 browser widths without page errors/overflow.
Saved Run38 reports supply display evidence; no fresh physical sweep or published
Connecting Ridge reproduction. Earth-mapFAIL, inverse projection residual and
native-frame/terrain uncertainty gaps remain. Whole-app/device acceptance open.

## Run42: executed-geometry replay, not new lunar validation

Two production2day windows and1152facility samples were replayed independently
in Python, including93distinct partial-disc times duplicated by co-located2m
profiles. Maximum absolute fraction error7.344456931512866e-9; <1e-7 tolerance.
All existing report fields exactly match rerun Run41 in the baseline scenario.
These checks verify serialization/arithmetic, not ephemeris/frame/terrain truth,
15strip convergence or source uncertainty. Earth-map FAIL and projection/native
validation gaps remain. See development/evidence/run42 and cumulative SOURCES.md.

## Run43: recorded geometry made inspectable

The selected-array skyline/Sun view displays executed geometry and distinct
terrain/effective light at exact recorded UTC. No physical formula, ephemeris,
terrain or sampling threshold changed. Eight added software tests and actual
component rendering pass; no new independent lunar validation or published
Connecting Ridge reproduction. Existing Earth-map FAIL, inverse-projection
residual, native source/frame and uncertainty gaps remain. Details and primary
source date clarification are in development/SOURCES.md.
