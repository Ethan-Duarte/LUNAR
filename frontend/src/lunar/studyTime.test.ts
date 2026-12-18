import { expect, it } from "vitest";
import { studyTimeGrid } from "./studyTime";

it.each([5, 10, 20, 60])("covers a complete 24 h study at %i minute cadence", step => {
  const start = Date.parse("2026-11-14T00:00:00Z");
  const g = studyTimeGrid(start, 1, step);
  expect(g.intervalCount).toBe(1440 / step);
  expect(g.endExclusiveMs - g.startMs).toBe(86400000);
  expect(g.lastSampleMs + g.stepMs).toBe(g.endExclusiveMs);
  expect(g.batteryStateCount).toBe(g.intervalCount + 1);
});
it("preserves an aligned fractional-day request and the full 60 day limit", () => {
  expect(studyTimeGrid(0, 1.25, 60).intervalCount).toBe(30);
  expect(studyTimeGrid(0, 60, 5).intervalCount).toBe(17280);
  expect(studyTimeGrid(0, 1 + 10 / 1440, 10).intervalCount).toBe(145);
});
it.each([NaN, Infinity, -1, 0, 0.5, 61, 1.001])("rejects invalid or unaligned duration %s", days => {
  expect(() => studyTimeGrid(0, days, 10)).toThrow();
});
it.each([0, -5, 7, NaN, Infinity])("rejects unsupported timestep %s", step => {
  expect(() => studyTimeGrid(0, 1, step)).toThrow();
});
it("rejects nonfinite start times", () => {
  expect(() => studyTimeGrid(NaN, 1, 10)).toThrow();
});
