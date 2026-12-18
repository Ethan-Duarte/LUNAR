/** Equal-duration, left-endpoint intervals for the base electrical model.
 * Unlike visibility output series, these values represent intervals, not endpoints.
 */
export function studyTimeGrid(startMs: number, days: number, stepMinutes: number) {
  if (!Number.isFinite(startMs) || !Number.isFinite(days) || days < 1 || days > 60 ||
      ![5, 10, 20, 60].includes(stepMinutes)) {
    throw Error("Invalid study time grid");
  }
  const rawCount = days * 1440 / stepMinutes;
  const intervalCount = Math.round(rawCount);
  // Permit floating-point roundoff, not an actual shortened final interval.
  if (Math.abs(rawCount - intervalCount) > 1e-8) {
    throw Error("Study duration must contain a whole number of timestep intervals; adjust days or timestep");
  }
  const stepMs = stepMinutes * 60000;
  return {
    startMs,
    endExclusiveMs: startMs + intervalCount * stepMs,
    lastSampleMs: startMs + (intervalCount - 1) * stepMs,
    stepMs,
    intervalCount,
    sampling: "left-endpoint constant over each interval" as const,
    batteryStateCount: intervalCount + 1,
  };
}
