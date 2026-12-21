import {simulatePower, validateSettings, type EngineeringSettings, type evaluateDesign} from './engineering';
import {generationChartData} from './generationChartData';

export type TaskStudy = {
  schema: string;
  model: string;
  start: number;
  timeGrid?: unknown;
  settings: EngineeringSettings;
  result: Pick<ReturnType<typeof evaluateDesign>, 'electricalConnected' | 'power' | 'generation' |
    'loadKW' | 'contact' | 'dsnContact'>;
};
type Task = {
  startIndex: number;
  durationMinutes: number;
  extraW: number;
  requireEarth?: boolean;
  requireDsn?: boolean;
};
const same = (actual: number[], saved: unknown) => Array.isArray(saved) &&
  saved.length === actual.length && actual.every((value, i) => Number.isFinite(value) && value === saved[i]);
const mask = (values: unknown, n: number) => Array.isArray(values) && values.length === n &&
  Array.from(values).every(v => typeof v === 'boolean');

// Restrict trial inputs to the evaluated bus. A replay checks every interval before any change.
export function previewTask(report: TaskStudy, task: Task) {
  try {
    const data = generationChartData(report);
    if (data.status !== 'computed') throw Error(data.reason);
    const {grid, loadKW} = data, n = grid.intervalCount;
    const {settings: s, result: r} = report;
    validateSettings(s);
    if (r.electricalConnected !== true)
      throw Error('Connect the habitat and all electrical facilities, then evaluate the base again.');
    if (s.requireDsn !== undefined && typeof s.requireDsn !== 'boolean')
      throw Error('Missing station contact rule.');
    const {startIndex, durationMinutes, extraW} = task;
    const count = durationMinutes / s.stepMinutes, end = startIndex + count;
    if (!Number.isSafeInteger(count) || count < 1)
      throw Error('Use a positive multiple of ' + s.stepMinutes + ' minutes.');
    if (!Number.isSafeInteger(startIndex) || startIndex < 0 || end > n)
      throw Error('Choose an earlier start or shorter duration to fit the recorded study.');
    if (!Number.isFinite(extraW) || extraW < 0) throw Error('Enter zero or more extra watts.');
    const stepHours = s.stepMinutes / 60;
    const baseline = simulatePower(r.generation, loadKW, stepHours, s);
    if (!same(baseline.socKWh, r.power?.socKWh) || !same(baseline.unmetKW, r.power?.unmetKW))
      throw Error('The saved charge or unmet demand differs from replay. Evaluate the design again.');
    const trial = simulatePower(r.generation, loadKW, stepHours, s,
      {startIndex, endExclusiveIndex: end, powerKW: extraW / 1000});
    const reserveKWh = s.reserveSoc * s.batteryKWh;
    // Match readinessModel's end-of-step charge and interval power tolerances.
    const below = (kWh: number) => kWh < reserveKWh - 1e-8;
    const baselineFailures: number[] = [];
    let firstNewBreach: number | null = null, taskPowerGaps = 0, taskReserveGaps = 0;
    for (let i = 0; i < n; i++) {
      const wasLow = below(baseline.socKWh[i + 1]), nowLow = below(trial.socKWh[i + 1]);
      if (wasLow || baseline.unmetKW[i] > 1e-6) baselineFailures.push(i);
      if (firstNewBreach === null && !wasLow && nowLow) firstNewBreach = i + 1;
      if (i >= startIndex && i < end) {
        if (trial.unmetKW[i] > 1e-6) taskPowerGaps++;
        if (nowLow) taskReserveGaps++;
      }
    }
    // Contact screens do not switch the load off. An absent mask can never prove contact.
    const gaps = (values?: boolean[]) => mask(values, n) ? values!.slice(startIndex, end).filter(v => !v).length : null;
    const earth = {required: !!(s.requireEarth || task.requireEarth), gaps: gaps(r.contact)};
    const dsn = {required: !!(s.requireDsn || task.requireDsn), gaps: gaps(r.dsnContact)};
    // Include outages in progress immediately after task completion. Require observed recovery.
    let zero = end;
    while (zero < n && r.generation[zero] > 1e-9) zero++;
    let recovery = zero;
    while (recovery < n && r.generation[recovery] <= 1e-9) recovery++;
    return {
      status: 'computed' as const, grid, loadKW, startIndex, end, count, reserveKWh, baseline, trial,
      baselineFailures, firstNewBreach, taskPowerGaps, taskReserveGaps, earth, dsn,
      extraKWh: extraW / 1000 * count * stepHours,
      addedUnmetKWh: Math.max(0, trial.unmetKWh - baseline.unmetKWh),
      zeroIndex: zero < n ? zero : null, recoveryIndex: recovery < n ? recovery : null,
    };
  } catch (error) {
    return {status: 'unavailable' as const, reason: error instanceof Error ? error.message : 'Task preview unavailable.'};
  }
}

export type TaskPreview = Extract<ReturnType<typeof previewTask>, {status: 'computed'}>;

export type StartSuggestion =
  | {status:'none'; reason:string}
  | {status:'found'; preview:TaskPreview};

// This is a conservative screen. A task can begin only above reserve, with enough
// subsequent samples to observe a zero-generation interval and return of generation.
// A proposed start must also catch up to the baseline battery by the study end.
export function findNextStart(report: TaskStudy, task: Task): StartSuggestion {
  const p = previewTask(report, task);
  if (p.status !== 'computed') return {status:'none',reason:p.reason};
  if ((p.earth.required && p.earth.gaps === null) || (p.dsn.required && p.dsn.gaps === null))
    return {status:'none', reason:'Required contact data are missing for this study.'};
  const {generation, contact, dsnContact} = report.result;
  const {batteryKWh: capacity, chargeEfficiency, dischargeEfficiency, stepMinutes} = report.settings;
  const n = generation.length, hours = stepMinutes/60, demand = p.loadKW + task.extraW/1000;
  const floor = Math.max(0,p.reserveKWh - 1e-8);
  let lastZero = n-2;
  while (lastZero >= 0 && !(generation[lastZero] <= 1e-9 && generation[lastZero+1] > 1e-9)) lastZero--;
  if (lastZero-p.count <= p.startIndex)
    return {status:'none',reason:'No later start has a recorded zero-generation interval and return of solar power after the task.'};

  // Invert net battery changes once for the constant-load suffix. A battery
  // that clips at full capacity cannot keep extra surplus for later use.
  const delta = (netKW:number) => netKW >= 0 ? netKW*hours*chargeEfficiency : netKW*hours/dischargeEfficiency;
  const needed = new Float64Array(n+1), gaps = new Uint32Array(n+1), change = new Float64Array(n);
  needed[n] = Math.max(floor, p.baseline.finalKWh-1e-8);
  for (let i=n-1; i>=0; i--) {
    needed[i] = Math.max(floor, needed[i+1] - delta(generation[i]-p.loadKW));
    gaps[i] = gaps[i+1] + Number((p.earth.required && !contact[i]) || (p.dsn.required && !dsnContact?.[i]));
    change[i] = delta(generation[i]-demand);
  }
  // Extra demand cannot repair an existing shortfall. Earlier failures remain visible.
  const first = Math.max(p.startIndex+1, (p.baselineFailures.at(-1) ?? -1)+1);
  const slack = 1e-10 + 8 * Number.EPSILON * n * Math.max(1,capacity);
  for (let i=first; i<=lastZero-p.count; i++) {
    const end = i+p.count;
    if (gaps[i] !== gaps[end]) continue;
    let energy = p.baseline.socKWh[i];
    if (energy < floor) continue;
    for (let j=i; j<end; j++) {
      energy = Math.min(capacity, energy+change[j]);
      if (energy < floor-slack) break;
    }
    if (energy < needed[end]-slack) continue;
    // Only the normal forward model may issue a recommendation.
    const q = previewTask(report, {...task, startIndex:i});
    if (q.status !== 'computed' || q.recoveryIndex === null ||
        (q.earth.required && q.earth.gaps !== 0) || (q.dsn.required && q.dsn.gaps !== 0) ||
        q.trial.socKWh.slice(i).some(value => value < floor) ||
        q.trial.unmetKW.slice(i).some(value => value > 1e-10) ||
        q.trial.finalKWh < q.baseline.finalKWh - 1e-8) continue;
    return {status:'found', preview:q};
  }
  return {status:'none', reason:'No later start meets the contact, supply, reserve and recovery checks within this study.'};
}
