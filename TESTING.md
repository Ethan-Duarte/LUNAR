# Verification

## Run 57

[Replay the browser checks and inspect the measurements](development/run57/README.md). Check polar mesh uploads, new terrain requests and fallback draws independently of frame rate. Repeat at overview and close range. Exercise Horizon, polygon closure and both Apollo camera stations. The rendered skyline check uses the ground and scan captures saved by the journey test.

## Run 56

[Rotation, ruler and image replay](development/run56/README.md) explains draw-level checks, cold loads and cache limits. See the [local setup](PUBLIC_LOLA.md) and [Apollo 11 control experiment](development/run56/APOLLO11.md).

## Run 55

[Reproduce the WebGL upload counts, imagery coverage and integrity checks](development/run55/README.md). Use the Run 55 public-site for those historical tests. Older tests refer to their original versions.

## Run 54

[Camera, whole-view and polar checks](development/run54/README.md) include real gestures, a network delay, a bad polar block, polar orientation checks and a map of the coverage evidence. Use a prepared Run 54 public-site. Run 53 historical commands retain the old gesture and camera assumptions.

## Run 53

[Full-view terrain verification](development/run53/README.md) includes the pixel audit, source sampling and browser recovery. Use [public-site setup](PUBLIC_LOLA.md) for the actual data.

## Run 51

[Global terrain testing](development/run51/README.md) covers local and cross-origin hosting, complete pack verification, corruption and retry, reference rays, design restoration and the 15° N control. [Host preparation](PUBLIC_LOLA.md) includes a post-deployment URL check.

## Run 50

Use a clean dependency install as below. The two bundled native profiles and the Earth comparison assets ship with source. Python helper tests require NumPy. The optional complete native replay uses the included 377-cell table.

~~~powershell
python -B -m unittest discover -s tools/lola_tiles -v
$env:LUNAR_EARTH60_ALL = '1'
npm test --prefix frontend -- nativeEarth.test.ts
Remove-Item Env:LUNAR_EARTH60_ALL
python -B development/run50/evidence.py
python -B development/run50/report.py
~~~

For the full grid test set LUNAR_LOLA_DATA to an already verified Science folder including the receipt and labels. Leave it unset to skip only that local-data test. See [terrain checks](development/run50/terrain/README.md). The development checkpoint retains the full optical and Earth investigation code and larger historical evidence. The compact Git copy has the inputs for the application, report and frontend tests.

## Automated

```sh
npm ci --prefix frontend
npm test --prefix frontend
npm run build --prefix frontend
python run_atlas.py --self-test
```

For Pages, set VITE_LUNAR_STATIC=true for the build. Run `python -m pytest -q` from engine. On Linux with Mesa/EGL available, `python qa/render_shaders.py` compiles/links the replacement globe/surface shaders; despite the historical filename, it does not render or verify the live browser interface.

The default suite verifies software behavior without writing tracked QA fixtures or shipped examples. Maintainers can set LUNAR_REFRESH_QA=1 explicitly when regenerating those files in a review checkout. The Run 44 default check compared hashes and modification times of 270 tracked QA and public files.

The optional manual “Earth visibility agreement” workflow recomputes the frozen terrain comparison and enforces the independent RMS and bias exit code. It has no deployment step. Reproduce it locally using the commands in development/evidence/run44/VALIDATION.md. That document also describes the Gläser 20-year comparison and independent observations still needed.

## User hardware

1. Confirm the LUNAR · Field Atlas browser title and record the reviewed source revision. Inspect globe relief, terminator, poles and terrain joins.
2. Toggle Deep shadows / Inspect in globe and surface views. Deep fill should stay dark as exposure changes.
3. Pick and change sites, orbit/zoom, switch views and inspect the gold observer marker.
4. Play/pause and scrub time; use Space/arrows outside form controls. Change analysis start explicitly.
5. Open historical scenes and check terrain placement and shadows.
6. In Advanced → Base, edit area/mast/storage, remove/undo a facility, calculate and compare the spatial examples.
7. Cancel project import; switch tabs; verify the page and current project remain usable.

Record build version, site/UTC, observer height, browser/GPU, expected behavior and a screenshot for a visual defect. Preserve console errors. See SCIENCE_STATUS.md for scientific limitations.

## Explicit Earth-map agreement gate

The optional browser audit computes a full fixed comparison but its Vitest PASS
means execution completeness only. Use the independent exit-code check afterward:

```sh
LUNAR_HOLDOUT=1 npm test --prefix frontend -- holdout.audit.test.ts
python tools/check_earth_holdout.py --out earth-agreement.json
python -m unittest tools.test_earth_holdout_contract -v
```

In PowerShell, set `$env:LUNAR_HOLDOUT='1'` before the npm command, then remove it
with `Remove-Item Env:LUNAR_HOLDOUT`. Gate exit 2 is a completed comparison outside
the fixed limits; exit 1 is invalid/incomplete input; exit 0 passes the declared
RMS/bias agreement limits. This does not certify the model. The gate alone reads
an existing report and never makes it fresh. Archive the calculation log and
report together. The fixed reference epoch/height equivalence remains unresolved.

## Two-point terrain diagnostic (separate from acceptance)

```sh
python -m unittest tools.test_polar_horizon_diagnostic tools.test_outlier_visibility_diagnostic -v
LUNAR_HORIZON_DIAGNOSTIC=1 npm test --prefix frontend -- holdoutHorizons.audit.test.ts
```

The optional export writes qa/holdout_horizons.json. Its normal-suite skip does not
mean its diagnostic results were accepted scientifically. Independent NumPy tools,
primary source receipts, reproduction commands and limits are documented in
`development/evidence/run04/DIAGNOSIS.md`. The newer terrain is not the exact source
of the old visibility reference; these results must not replace the fixed holdout.

## Matched near-field implementation check

```sh
python -m unittest tools.test_matched_horizon -v
python tools/check_matched_horizon.py --input development/evidence/run05/matched-input.json --out matched-result-local.json
LUNAR_MATCHED_HORIZON=1 npm test --prefix frontend -- matchedHorizon.audit.test.ts
```

This compares two fixed sites on identical production terrain and 500 matched ray
samples to10 km. Compact fixtures are included; no raw DEM download needed. The
optional exporter is separately run, skipped in the ordinary suite, and writes
qa/matched_horizon.json. Exit 0 of the Python comparison means declared numerical
agreement, not a physical-site acceptance pass. Disc diagnostic reports now record
an explicit radius; pass `--earth-radius-km 6378.137` to match current browser inputs
or 6371 to reproduce the historical diagnostic assumption. Neither choice changes
production constants or resolves reference-model identity by itself.

### Run06 reproducible checks
From checkout root: `npm test --prefix frontend` (158 pass/4 optional skip),
`npm run build --prefix frontend` (pass, existing bundle warning). New metadata
tests are modelAssumptions.test.ts plus assertions in planner.integration.test.ts.
Run the four diagnostic unittest modules documented in the machine queue (21 pass).
Full Python engine suite was not rerun. No visual interaction changed or rendered
UI acceptance performed. Tests write historical QA JSONs; review those separately.

Optional independent native registration: install numpy, rasterio1.5.2 and
pyproj3.8.0 in a separate environment. Use the source from Run04 DIAGNOSIS and put
LDEM_75S_60M.LBL beside LDEM_75S_60M.IMG (case matters). Run:

```text
python tools/audit_native_registration.py --label LABEL_PATH --out registration-local.json
```

LABEL_PATH is the actual primary label location, not an invented user path.
Expected output: affineRegistrationStatus PASS, overall/projectionRoundtripStatus
FAIL and exit2, maximum1.7105255523e-6 m against1e-6 m (versions recorded under
run06). Height residual0. Do not convert this strict failure into PASS or tune a
shift to improve the old visibility benchmark. Source image SHA256 remains
d6d65d69c81af3936cc667ced1c0bb1dcd2486f8bbb6215ede0645177dac6ce2.
Raw raster is not in the review ZIP. Metadata/receipts/results are included.

### Run07 Python provenance reproduction
Install `engine/requirements.txt` in the chosen environment. From `engine/`:
`python -m pytest -q` (75 pass); focused: `python -m pytest
 tests/test_model_assumptions.py -q` (one line,7 pass). Tests exercise actual
analyze/terrain export and JSON round trip with a recording fake SPICE provider,
all three sampling branches, unknown injected provenance and hash-failure cleanup.
They do not require kernel downloads and do not validate SPICE astronomy. Warnings
are from installed pytest/anyio and existing raster affine API deprecations.
Run07 did not rerun frontend158/4/build or numeric21; those are Run06 evidence.
No visual source changed. Actual CLI/API metadata export follows existing analysis
commands and the study object; new reports include study.modelAssumptions.

### Run08 declaration comparison
From root: `python -m unittest tools.test_model_assumption_comparison
 tools.test_earth_holdout_contract tools.test_polar_horizon_diagnostic
 tools.test_outlier_visibility_diagnostic tools.test_matched_horizon -v`
(on one line):32 pass. New comparison tests alone11 pass. Tests cover actual Python
manifest factories, raw/worker/site adapters, unknown legacy input, radius/alias
differences, malformed metadata/JSON, timezone/range checks, source-file hashes,
stale-output invalidation and refusing to overwrite input evidence.

Actual production worker suite: `npm test --prefix frontend --
 planner.integration.test.ts` (9 pass). To export the real report, set
LUNAR_ASSUMPTIONS_EXPORT to an absolute writable JSON file path before that command;
only the first real Connecting Ridge case writes it. Do not set it to an input.
Test output QA artifacts should be reviewed separately. No rendered UI changed.
See development/USER_MACHINE_TASKS for CLI examples and expected exits2/3. The
current diagnostic intentionally never emits a whole-input success; terrain
identity is missing. Exit1 produces INVALID_INPUT when output can be written; if
output writing itself fails, stderr/exit1 mean no fresh output is guaranteed.
Full frontend158/4/build areRun06, Python75 areRun07; not rerun this session.

### Run09 exact frame-kernel audit
With NumPy/SpiceyPy (standard engine dependencies), from root:
`python -m unittest tools.test_frame_alias_audit -v` (9 pass). Combined diagnostic
modules through Run08 plus this module:41 pass. Fake-SPICE unit tests cover
hash mismatch before load, wrong direct target, nonidentity/nonfinite matrices,
load cleanup, missing metadata, CLI errors and preserving inputs.

```text
python tools/audit_frame_alias.py --kernel development/evidence/run09/moon_de440_250416.tf --metadata development/evidence/run09/ephem-metadata.json --out frame-local.json
```

Run as separate process: kernel pool is cleared on entry/exit. Real execution
with SpiceyPy8.4.0/CSPICE_N0067 passed direct identity and4 explicit ET epochs,
all errors0. The included deliberate negative-frame-metadata.json instead produces
exit2/FAIL and max error0.0003815212082; it is not actual browser metadata.
Exit0 means only this scoped alias check passed; exit1 means invalid/runtime error.
No binary PCK/SPK/LSK needed for this direct fixed alias path; this is not a
coverage/absolute orientation test. No full frontend/build/Python engine or GPU
retest this run. Source receipt, snapshots, versions/results are in run09 evidence.

### Run10 browser terrain identity
Full `npm test --prefix frontend`:177 passed/4 optional skipped;
`npm run build --prefix frontend`:PASS, existing bundle warning. New terrainIdentity
unit file has18 cases; worker integration adds one unavailable-crypto workflow
with unchanged30-hour power accounting. Tests cover single-pixel/grid/frame/order/
fallback differences, array views, canonical NaNs, partial chunks, missing crypto,
shared input and malformed metadata. Canonical bytes/root are checked using Node
crypto separately from the production Web Crypto call. No browser/GPU render test.

New source comparison adapter test brings tools.test_model_assumption_comparison
to12 cases; with existing numeric/gate modules33 pass. Fresh actual worker report
export and exact old-report comparison are in run10 evidence. Excluding only new
terrainInputIdentity, every report JSON field equals the retainedRun08 report.
Full Python75, frame audit and external holdout remain prior evidence, not rerun.
Original source identity stays unknown; self-comparison does not certify accuracy.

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

Run27: npm test --prefix frontend -- episodeBudgetEvidence.ui.test.tsx rechargePower.ui.test.tsx BasePlanner.ui.test.tsx:29pass. Full npm test --prefix frontend:300pass/7optional skips; npm run build --prefix frontend passes, existing bundle warning. DOM receipt development/evidence/run27/budget-ui-receipt.json. No new rendered-browser/GPU/Python/SPICE/scientific validation. Existing complete project current/baseline export and clock/camera invariance regression retained.


## Run28

Run28: targeted episodeBudgetReceipt.test.ts episodeBudgetReceipt.ui.test.tsx BasePlanner.ui.test.tsx22pass. Full frontend307pass/7optional skips; TypeScript/Vite build pass (existing bundle warning). Real JSON Blob MIME/bytes/name/objectURL cleanup checked in happy-dom; actual browser downloads/layout/GPU not checked. LUNAR_EPISODE_RECEIPT_EXPORT optionally saves unrounded receipt; reference development/evidence/run28/selected-episode-receipt.json. Initial failed censor test assumption corrected with synthetic censored trace; no model/data edit.


## Run29

Run29 targeted generationChartData.test.ts GenerationChart.ui.test.tsx BasePlanner.ui.test.tsx:23pass. Full frontend315pass/7optional skips; TypeScript/Vite build pass(existing warning). ActualMay8640interval extrema/2519boundary audited; zero/constant/negative/nonfinite/sparse/missing/grid inputs and chart alignment/store/export tested. Optional LUNAR_GENERATION_CHART_EXPORT saves adapter receipt. No fresh rendered-browser/GPU/Python/SPICE/scientific validation.


## Run30

Run30 fromengine: python -m pytest -q tests/test_terrain_nodata.py11pass; python -m pytest -q102pass(14existingAffinewarnings). Isolated requirements environment versions in development/evidence/run30/python-packages.txt. Reproducer audit_nodata.py outputs30,10,null,null using real samplers/syntheticGeoTIFFs. Initial4fail includes genuine2calibration/1infinity checks and fixture projection-roundtrip conflation; corrected expected analytic coordinates retains1e-10interpolation assertion, strict projectiongate unchanged. No freshfrontendbuild/tests/rendering or independentscience.


## Run31

Run31 targeted test_horizon_sampling_coverage.py12pass; fullPython114pass with17AffinePendingDeprecationWarnings. ActualpipelineJSON and4exactarchivedRun30comparisons included. OptionalLUNAR_HORIZON_COVERAGE_EXPORT saves discretecoverage receipt; evidence/run31/audit_horizon_coverage.py reproduces regressionJSON. No freshfrontendbuild/tests, rendered/GPU or independentlunarvalidation.

## Run 32 coverage audit

From the engine directory, run
`python -m pytest -q tests/test_audit_horizon_coverage_cli.py tests/test_horizon_sampling_coverage.py`
and `python -m pytest -q`. The targeted suite passed 19 tests and the full
engine suite passed 121, with 17 existing affine deprecation warnings.
Subprocess tests use local synthetic raster inputs and the public command.
Full logs, dependency versions and a generated JSON example are in
development/evidence/run32.

## Run 33 sampler comparison

Run the local terrain audit and horizon coverage test modules together.
The 23 focused tests include four public CLI subprocess comparisons. The
engine suite passed 125 tests. Recorded evidence is in development/evidence/run33.

## Run 34 task windows

The frontend suite passed 317 tests with seven optional skips. The production
build passed. Task-window tests cover contiguous intervals, optional contact,
UTC interval endpoints, invalid duration and guarded viewer inspection on a
retained base study. Real-browser visual acceptance is pending.

## Run 35 task window comparison

Run `npm test --prefix frontend -- TaskWindowComparison.ui.test.tsx TaskWindows.ui.test.tsx BasePlanner.ui.test.tsx`.
See development/evidence/run35 for full and final focused frontend results.
The saved May record and controlled outages exercise window boundaries,
extra Earth contact, trace admission and mismatched cadence.

## Run36 operating changes

`npm test --prefix frontend -- OperatingChanges.ui.test.tsx TaskWindowComparison.ui.test.tsx BasePlanner.ui.test.tsx`
passed 25 focused tests. Full suite/build evidence is in
development/evidence/run36. Tests cover analytical overlap, long-grid accounting,
swapping designs, one-interval losses, sparse trace refusal, pagination, filters,
viewer callback routing and the retained May study. Browser acceptance remains
open. No new scientific validation was attempted.

Run36 final verification completed with 326 frontend tests passed, seven optional
audits skipped, and a successful production build with the existing large-bundle
warning. No engine suite was rerun.

## Run37 selected-screen explanations

31 focused tests passed for OperatingScreenDetails, OperatingChanges,
TaskWindowComparison and BasePlanner. Full frontend332pass/7optional skips and
production build passed. Evidence/run37 retains logs and an independent saved
May accounting receipt. Missing required evidence, range guards, thresholds,
overlapping failures and optional/contact requirements are checked. Browser
startup is blocked by socket permissions. Engine and scientific accuracy tests
were not rerun in this increment.

## Run38 reproducible illumination/height checks

From repository root

```powershell
npm test --prefix frontend -- illuminationMetrics.test.ts planner.integration.test.ts
$env:LUNAR_HEIGHT_AUDIT='1'
$env:LUNAR_HEIGHT_OUT='../development/evidence/run38'
npm test --prefix frontend -- heightComparison.audit.test.ts
Remove-Item Env:LUNAR_HEIGHT_AUDIT
Remove-Item Env:LUNAR_HEIGHT_OUT
python development/evidence/run38/check_height_summary.py
python development/evidence/run38/plot_height_comparison.py
```

Output directory resolves relative to frontend. Plot script needs matplotlib.
Focused17passed; explicit audit1passed; full339passed/8optional skips; buildpassed.
Raw reports, independent receipt and limitations retained. Analytical agreement
and paired runtime inputs are software/numerical evidence, not validation of the
absolute terrain/frame or a published lunar site result. No UI rendering changed.

## Run39 near-field sensitivity

Run focused `npm test --prefix frontend -- nearFieldAudit.test.ts illuminationMetrics.test.ts`.
Optional real-data audit uses LUNAR_NEAR_FIELD=1 and nearField.audit.test.ts;
commands/expected outputs are in development/USER_MACHINE_TASKS.md, Run39 section.
Five new tests prove production20m matching on controlled terrain, ray-set
monotonic bounds, explicit spherical height geometry and invalid-control handling.
Real-data audit checks all720bearings and16cases, plus exactRun38summary matching.
Independent Python checks are retained in evidence/run39. Full344pass/9optional
skips, focused12pass, explicit audit1pass, buildpass. No production/UI change.

## Run40 exact-coincident network regression

Run `npm test --prefix frontend -- coincidentLinks.test.ts network.test.ts engineering.test.ts planner.integration.test.ts` (41 passed).
Set LUNAR_COINCIDENT_AUDIT=1 for coincidentPlanner.audit.test.ts (one test replays
two30-day retained pilot cases); unset afterwards. Run
`python development/evidence/run40/check_replay.py` for independent saved-array
identity and generation/energy accounting. Full suite351passed/10optional skips;
TypeScript/Vite buildpassed. Red baseline5failed/2passed is retained. New policy
is exact coincidence only, not a negative-clearance tolerance. No UI changed.

## Run41 height-inspector workflow

`npm test --prefix frontend -- heightInspector.test.ts HeightInspector.ui.test.tsx BasePlanner.ui.test.tsx` gives29passes.
Full suite364passes/10optional skips; production buildpass.13new cases cover
recorded-control guards, coupled changes, absent legacy summaries, labels,
selection and keep-baseline/edit/reevaluate through a mocked Worker response
with actual retained reports. Real component/CSS were rendered and inspected in
Chromium at viewport widths960/390; no overflow or page errors. Text receipt in
development/evidence/run41/browser-component-check.json. Screenshots were temporary
inspection aids. No new numerical/scientific worker sweep or whole-app GPU test.

## Run42 checks

Full frontend370passed/10optional skipped; TypeScript/Vite build passed. Six new
skyline tests cover flat/full/hidden/partial light, off-centre ridge,360degree seam,
JSON serialization, copies, invalid arrays/ranges/grids and sample bounds. Real
worker assertions replay selected exact UTC samples. Retained diagnostic
check_skyline.py independently checks both actual2day reports (standard library).
plot_skyline.py needs NumPy/Matplotlib. No engine changes/tests or UI acceptance
this run; diagnostic PNG inspected. Baseline equality script requires recovered
Run41 sibling path specified in its docstring. See evidence/run42 for logs.

## Run43 verification

378 frontend tests pass / 10 optional audits skipped; build passes with existing
chunk-size warning. Eight added receipt-binding, component and BasePlanner
workflow tests cover site/height/grid/cadence guards, sample bounds/reset/seam,
legacy handling, replay disagreement, wide-disc drawing limit and exact array
jump/export preservation. Existing production-worker tests also passed; no new
physical sweep or Python-engine run. Actual React/CSS with retained worker report
rendered/inspected at widths960/390; no page errors or horizontal overflow.
This is component acceptance, not whole-app GPU/device/terrain validation.
Browser fixture instructions and text receipt: development/evidence/run43/.
