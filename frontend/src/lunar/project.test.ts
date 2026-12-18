import { it, expect } from "vitest";
import { baseProjectCriteria, observationProject } from "./project";
it("rejects conflicting, partial or out-of-range base project assumptions", () => {
  const pair = { minSunFrac: 0.5, earthMaskDeg: 0 };
  expect(baseProjectCriteria(pair)).toEqual(pair);
  for (const bad of [
    { ...pair, minSunFrac:null }, { ...pair, earthMaskDeg:16 }, { ...pair, observerM:-1 },
    { criteria:{...pair, observerM:2} }, { ...pair, criteria:pair }, { criteria:{criteria:pair} },
    { criteria:{earthMaskDeg:1}, observerM:2 },
  ]) expect(() => baseProjectCriteria(bad)).toThrow(/criteria/);
});
const fixture = {
  schema: "lunar-project-1",
  pins: [{ lat: -89, lon: 222, label: "Hub" }],
  time: 1794614400000,
  observer: 10,
  criteria: { minSunFrac: 0.999, earthMaskDeg: 5 },
  quality: "high",
  layer: "natural",
};
it("preserves shared scientific and display assumptions in a valid observation project", () => {
  const p = observationProject(fixture);
  expect(p.criteria.earthMaskDeg).toBe(5);
  expect(p.observer).toBe(10);
  expect(p.time).toBe(fixture.time);
});
it("rejects invalid coordinates and assumptions before state can be changed", () => {
  expect(() =>
    observationProject({ ...fixture, pins: [{ lat: 91, lon: 0 }] }),
  ).toThrow();
  expect(() =>
    observationProject({
      ...fixture,
      criteria: { minSunFrac: 2, earthMaskDeg: 0 },
    }),
  ).toThrow();
  expect(() => observationProject({ ...fixture, observer: -1 })).toThrow();
});
it("retains the chosen observer and independent study anchor between computers",()=>{
  const p=observationProject({...fixture,activeIndex:0,windowStart:fixture.time-86400000})
  expect(p.activeIndex).toBe(0)
  expect(p.windowStart).toBe(fixture.time-86400000)
  expect(()=>observationProject({...fixture,activeIndex:1})).toThrow()
  expect(()=>observationProject({...fixture,windowStart:NaN})).toThrow()
})
