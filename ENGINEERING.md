# Connected-base screening model

In Advanced → Base, place a habitat, power installation and optional relay/resource/landing facilities. Select each facility to edit its position, role, area or mast height. Use × to remove a facility and Undo to restore it. Recalculate after changes; old results are invalidated.

Solar area, efficiency, derating, panel mode and eclipse geometry determine modeled generation. Load, storage capacity, initial charge, reserve and charge/discharge efficiencies determine the finite-window energy balance. Ending charge matters; a study that survives once is not proof of repeated-cycle sustainability.

Links are sampled straight terrain-clear corridors. The shared electrical bus is idealized: a relay/bus-junction height is not an engineered elevated cable design. Geographic separation is not traverse routing. Pad exclusion distance is a user constraint, not a plume/debris calculation.

Optional RF screening uses free-space link assumptions and supplied gains, frequency, receiver/noise and rate settings. It does not establish operational antenna performance. Earth-centre visibility and station-specific DSN access are distinct. DSN tables cover November–December 2026 and exclude scheduling, weather and capacity.

Use the before/after spatial example to compare a selected 2 m versus 10 m junction. It is a demonstration chosen to expose a connectivity change, not a blind optimization validation. Inspect joint timing, unmet energy, storage requirement and boundary-censored outages before interpreting a result.

Boulders, bearing strength, thermal survival, vehicle dispersion, actual cables, communications operations and launch-plume transport remain unmodeled. Source evidence and numerical checks are in qa and engine/reports.

## Time intervals and exported sizing scope

Base electrical profiles contain left-endpoint values held constant over equal
5, 10, 20 or 60 minute intervals. Battery charge contains one extra endpoint
state. A request must cover a whole number of these intervals; an unaligned
fractional-day request is rejected instead of silently dropping its final portion.
Aligned fractional days remain supported (for example 1.25 days at 60 minutes).

New evaluation reports include `timeGrid` with the interval count, last sampled
instant and exclusive end. `batterySizing` records the initial SOC, reserve and
finite-mission, power-only scope. The reserve applies through the final state;
there is no requirement to return to the initial charge. These additive metadata
fields do not turn the recommendation into a repeating-cycle or NASA EESD result.
Existing reports without these fields remain historical reports.

### Run06 report assumptions
Base evaluation reports expose additive `modelAssumptions`. The ephemeris loader
preserves supplied frame/correction/hash declarations; absent values are null and
valid-looking hashes are `provided-unverified`, never certified. Constants are
read from the executed browser model. This is browser-specific provenance; the
Python site's SPICE observer treatment and legacy holdout binary are separate.

### Run07 Python study assumptions
Python site studies export `site.study.modelAssumptions`. CLI/API serialize the
existing study object, so additive provenance survives JSON export and frontend
`studyFromResponse` retains the object. No new UI is implemented. Production
SPICE conventions share constants with actual calls. Required input files are
stream-hashed; identity/coverage is not independently verified. Injected astronomy
remains explicitly unknown. Python Earth radius6371km and browser6378.137km stay
unchanged; exact frame strings/observer conventions require explicit comparison.

### Run08 comparison diagnostic
`tools/compare_model_assumptions.py` reads full report wrappers or known raw
manifests; it never compares metric values, transforms frames or changes inputs.
It reports field-level MATCH/DIFFERENT/UNKNOWN and hashes input JSON files.
Current producer terrain hashes are absent: no whole-input success is emitted.
Exact frame-name differences are flagged with alias equivalence unresolved.
This is a standalone CLI, not an app flow or scientific acceptance criterion.

### Run09 exact-FK alias audit
`tools/audit_frame_alias.py` is a dedicated-process SPICE diagnostic: it clears
the kernel pool, loads only the hash-checked FK, inspects direct TK rotation and
samples transforms. It does not compute sky states or absolute lunar orientation.
The included official FK matches shipped ephemeris metadata; MOON_ME is identity
alias of MOON_ME_DE440_ME421 there. Do not normalize generic names globally or
change the comparison CLI's exact-declaration policy without hash-conditioned
evidence. Error output invalidates stale results when writable; inputs protected.

### Run10 runtime terrain fingerprint
Evaluation reports include terrainInputIdentity (schema lunar-runtime-height-source-1).
It fingerprints decoded Float32 values and numeric registration/source precedence,
including global fallback, using sequential1MiB canonical chunks and a JSON manifest
root. It is neither a hash of original PNG/DEM files nor proof of source frame or
accuracy. NaN payloads canonicalize; labels/render flags are excluded. No caching
of mutable arrays; SharedArrayBuffer rejected as unknown. Missing Web Crypto or
invalid identity input marks identity unavailable without replacing heights or
cancelling analysis. No GPU visual flow changed. Comparison CLI exposes a distinct
runtime field while original source identity remains unknown.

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

Run27 adds read-only selected budget UI using evaluated report/index memoization and existing exact-replay helper. Basic totals, Advanced combined residual; no report/worker/export/clock mutations. See development/PROJECT_CHECKPOINT.md.


## Run28

Run28: episodeBudgetReceipt exports raw selected accounting plus detached studyEvidence. RechargePowerView uses existing JSON Blob download utility. No live-store fallback, worker/physics/complete-project export changes. Summary omits replay arrays/data bytes and says so explicitly.


## Run29

Run29 generationChartData validates evaluated model/grid/generation/total-load declarations. GenerationChart separates kW from storage kWh, uses contiguous min/max envelopes with exact selection cuts; no interpolation or physical/export/store changes.


## Run30

Run30 point DEM sampling now applies band scale/offset after authoritative masks and independently checks affine footprint/finite coordinates. RasterWindow canonicalizes nonfinite calibrated cells to NaN. Nearest vs bilinear methods and explicit stack precedence unchanged. Prior scaled-point studies may need rerun; no blanket NASA/browser result change inferred.


## Run31

Run31 additive Horizon.sampling_coverage records actual callback validity by ray and discrete range index; actualmission JSON includes it. Legacy/smoothNone. No resampling or threshold/mathchanges; nonfinite/non1Drange grids reject. Missing runs do not establish continuouscoverage or sourceuncertainty.

## Local terrain coverage audit

Run `python engine/scripts/audit_horizon_coverage.py --help` from the checkout
root. Supply a local lunar DEM and site coordinates. The command emits strict
JSON to stdout, with calibrated site elevation, declared raster metadata and
validity for each sampled ray. Use `--sampling adaptive` for native-pixel
bilinear sampling with the adaptive grid, or `--sampling nearest` for
nearest-pixel sampling with the uniform grid. See the current development
checkpoint for an example and input caveats.

## Run38 recorded illumination definitions

Worker facility reports include optional `illumination.terrain` and
`illumination.effective` summaries. Mean visible fraction averages fractions with
explicit interval durations. Any-Sun time counts fraction strictly above recorded
1e-12 numerical epsilon. Longest sampled darkness carries a boundary-censor flag.
The effective trace preserves the existing terrain times eclipse-factor model.
These are geometry diagnostics, distinct from panel incidence, derating, cable
connectivity and stored electrical energy. See development/evidence/run38 for a
controlled height experiment and its substantial unresolved near-field limits.

## Run40 exact local geometry convention

After validating finite terrain and nonnegative finite endpoint mast heights,
exactly coincident Cartesian endpoints have no interior terrain segment. They
return clear local geometry, pathKind=coincident, samples=0 and
minClearanceM=null. Null is not a measured zero clearance. Distinct heights at
the same site remain a vertical sampled path; every nonzero segment retains
strict negative-clearance blockage. There is no new clearance tolerance.

The preliminary ideal electrical bus can connect these local components.
This does not establish a deployable cable or a radio antenna coupling model.
The RF helper and its existing 1 m minimum distance convention are unchanged;
its zero-range margin must not be interpreted as physical RF validation.
Old report JSON keeps its original result; recalculate after adopting this fix.
NASA-PROPAGATION-2008 motivates the scope distinction, not this local policy.

## Run41 recorded array-height inspector

After evaluation in Advanced Base, expand Array height and obstruction inspector.
Keep the current report as baseline, edit one solar array's mast and reevaluate.
Select the array in the inspector. Separate metrics show average visible disc,
any-Sun duration, boundary-censored sampled shadow, effective illumination,
whole-layout delivered energy/unmet demand and connectivity. The recorded horizon
candidate is a sampled bearing/range, not a surveyed obstacle or full skyline.
Height-only attribution requires matching recorded controls and no other facility
change; otherwise the view labels a scenario comparison. Missing old summaries
remain unavailable. Source declarations/fingerprints do not certify lunar accuracy.
Exact co-located links explain local geometry with no interior samples. No new
horizon, illumination, electrical or RF formula is introduced.

## Recorded skyline receipt (Run42)

Evaluated facility profiles optionally include skylineEvidence, preserving the
executed skyline, blocking ranges and full-precision Sun az/el/radius on the exact
left-endpoint grid. Complete project JSON preserves this raw report. Units/local
ENU conventions are explicit; source/frame identity lives in the parent report.
Zero range means fallback/no sampled range, not a zero-distance obstacle. Inspect
one recorded sample with inspectSkylineSample; it reuses production15strip
discVisibleFraction, not centre-only elevation clearance. No physics change.

## Recorded skyline inspection (Run43)

Advanced Base's height inspector now scrubs the selected array's actual saved
skyline/Sun receipt and uses the production full-disc fraction. Receipt site,
height, grid and angular step must agree with the parent report. Local azimuth
wraps across the seam; axes differ in scale. A wide/near-zenith local drawing is
explicitly unavailable rather than implying a valid plot. The viewing action
uses existing coverage validation, pauses playback and requests selected-array
location without changing the study/export. This does not verify camera height
or physical source accuracy. Missing legacy receipts require reevaluation.
