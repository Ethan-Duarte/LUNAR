# Choose a time for a powered task

Run 50 · 18 December 2026 · Advanced → Base → Evaluate design → Preview a powered task

Use a connected design. Set the additional watts and duration, then drag the start in UTC. The minus and plus controls move one study interval. The lavender marker indicates the task. Dashed blue shows the baseline, mint the trial, rose ticks the original power or reserve failures. The dot marks the first additional state below reserve, including a delayed recovery. The design, exported report and project stay unchanged. Only an explicit inspect action moves the viewing clock. The other tool, **Find task windows**, still evaluates readiness at the unchanged load.

**Find next start** checks strictly later starts on the recorded grid. **Use proposed start** applies the first passing choice to this preview. Editing the settings clears the offer. Earlier design failures remain visible. A suggestion addresses this demand and the selected contact rules within this record. It does not certify the design.

## What changes in a recorded study

The included [example](example.json) replays the archived Run 14 alternate-window report, 30 days at five minutes per interval. With a 300 W load for one hour, a 100 kWh battery, 20 kWh reserve, and 1 kW baseline, the same demand has three different outcomes.

| Start UTC, 2027 | Screen | Added unmet energy | Charge at task end | Minimum from start | Earth samples available |
|---|---|---:|---:|---:|---:|
| May 20 22:40 | Selected trial | 0.300 kWh | 0.000 kWh | 0.000 kWh | 0/12 |
| May 21 08:55 | Next, no contact required | 0 | 24.068 kWh | 20.279 kWh | 0/12 |
| May 26 00:25 | Next, Earth required | 0 | 100.000 kWh | 64.749 kWh | 12/12 |

All three end at 100 kWh. The study already contained 1,101 intervals with insufficient power or reserve. At the selected time the battery was already empty, so a new reserve crossing alone would miss the extra deficit. The recorded station mask is missing. Requiring DSN prevents a recommendation. These numbers describe a specific model replay. Conditions on the Moon and station service have not been independently confirmed.

## Calculation and guardrails

- The solver uses recorded delivered generation, total demand including facilities, initial stored energy, capacity and both efficiencies. Replaying the original bus must exactly reproduce every charge and unmet-demand sample before the preview can proceed. Disconnected electrical designs, unsupported grids, mismatching samples, negative demand and off-grid tasks are rejected.
- Additional demand in kW equals watts divided by 1,000 during the half-open task interval. The same electrical solver continues through the recorded end. Charge states include both endpoints. Baseline interval warnings use the readiness thresholds of 1e−6 kW unmet and 1e−8 kWh reserve tolerance. A new low state is where the baseline met reserve at the same instant.
- Contact is checked for each task interval. Study requirements cannot be disabled. Geometry and any recorded link checks stay unchanged. Missing required data block the suggestion. The trial draws power even if contact fails.
- Follow-up requires at least one interval at or below 1e−9 kW of solar generation at the bus on or after task completion and a subsequent interval above that threshold. A gap already underway at task end counts. Otherwise follow-up is marked truncated. An outage in generation can be bridged by battery supply.
- The next-start search precomputes remaining battery requirements backward from the baseline final charge, then tests later starts in order. A candidate must have reserve from its start through study end and catch up to baseline final charge within 1e−8 kWh. Each proposed start is rechecked with a complete forward replay and no unmet power above 1e−10 kW from that start onward. The search can skip earlier baseline failures because extra demand cannot remedy them. It can decline a short study with uninterrupted solar input even when the selected task appears feasible.
- This is a single constant extra load on an ideal shared bus. Battery aging, power-rate limits, thermal loads, task interruption and station scheduling require other models. The initial 100 W for 60 minutes is an editable illustration.

## Evidence and reproduction

The Run 46 acceptance day has 1,000 Wh initial storage and capacity, a 200 Wh reserve, perfect efficiencies, 200 W demand, and 300 W solar input except at 17:00–21:00 UTC. At 16:00 a one-hour 100 W task consumes surplus and ends full. At 17:00 it ends at 700 Wh, drops below reserve at 21:00 with 100 Wh remaining, and ends the study at 400 Wh versus 500 Wh for the earlier start. Both deliver the full load. Adding another gap from 02:00–06:00 produces a separate test where the proposed move from 02:00 to 06:00 eliminates the additional reserve failure.

From the source tree's `frontend` directory with dependencies installed, use these commands.

```sh
node ../development/run50/schedule/example.mjs
npx vitest run --maxWorkers=2 src/lunar/poweredTask.test.ts src/lunar/PoweredTaskPreview.ui.test.tsx src/lunar/engineering.test.ts src/lunar/BasePlanner.ui.test.tsx
```

[62 checks passed](tests.log) across these four files, including exact zero-watt replay of 8,641 charge states and 8,640 unmet-demand samples, report immutability, unavailable contact, delayed charge recovery, zero capacity, energy accounting and 72 deterministic schedule comparisons against exhaustive forward replay. The application type check also passed. Chromium component checks at [330 px](preview-330.png) and [480 px](preview-480.png) exercised the recorded case without horizontal overflow. Requiring Earth, accepting the offer and inspecting its start dispatched the expected 2027-05-26 00:25 UTC timestamp. These images isolate the panel using the application stylesheet.

## Scientific context

Gregg Rabideau, Joseph Russino, Andrew Branch, Nihal Dhamani, Tiago Stegun Vaquero, Steve Chien, Jean-Pierre de la Croix and Federico Rossi, JPL, [Planning, scheduling, and execution on the Moon: the CADRE technology demonstration mission](https://superintelligence.jpl.nasa.gov/public/documents/papers/rabideau-aamas2025-cadre.pdf#page=6), AAMAS, May 19–23, 2025. Sections 3.2.2–3.2.4 rechecked December 18, 2026. CADRE models rover charge using task loads and also considers temperature. Its base station uses lander power. The task-aware planning concept motivates this preview. LUNAR's battery, thresholds and acceptance checks are independent engineering assumptions.
