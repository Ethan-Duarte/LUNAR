// @vitest-environment happy-dom
import { afterEach, it, expect, vi } from "vitest";
import { act, render, screen, fireEvent, cleanup } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { BasePlanner } from "./BasePlanner";
import { useStore } from "../store";
import * as science from "./science";

vi.mock("./dsn", async original => ({
  ...await original<typeof import("./dsn")>(),
  loadDsn: async () => { throw Error("No DSN table in this UI test"); },
}));

const original = useStore.getState();
const key = "lunar.base.v1.1";
const props = {
  ready: true,
  advanced: true,
  ephem: null,
  sourceOf: () => ({ terrains: [], global: { width: 8, height: 4, h: new Float32Array(32) } }),
  windowStart: Date.parse("2026-11-14T00:00:00Z"),
  onLocate: vi.fn(),
};

function demo(which = "before") {
  return JSON.parse(readFileSync("public/lunar/examples/spatial-" + which + ".json", "utf8"));
}

async function open(project: unknown) {
  const file = new File([JSON.stringify(project)], "base.json");
  await act(async () => {
    fireEvent.change(screen.getByLabelText("Open base project"), { target: { files: [file] } });
  });
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  props.onLocate.mockReset();
  useStore.setState(original, true);
});

it.each(["before", "after"])("loads and reexports the shipped %s spatial demo from its button", async which => {
  const project = demo(which);
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    expect(url).toMatch(new RegExp("/lunar/examples/spatial-" + which + "\\.json$"));
    return Response.json(project);
  }));
  useStore.getState().setAssumptions({minSunFrac: 0.99, earthMaskDeg: 10, observerM: 5});
  const save = vi.spyOn(science, "exportFile").mockImplementation(() => {});
  render(<BasePlanner {...props}/>);
  fireEvent.click(screen.getByText("Load spatial demo · " + which));
  await screen.findByRole("button", {name: /Remove Solar array/});
  expect(props.onLocate).toHaveBeenCalledOnce();
  expect(useStore.getState().criteria).toEqual({ minSunFrac: 0.5, earthMaskDeg: 0 });
  expect(useStore.getState().observerM).toBe(2);
  expect(useStore.getState().windowStart).toBe(project.start);
  fireEvent.click(screen.getByText("Save complete base project ↓"));
  const exported = JSON.parse(String(save.mock.calls[0][1]));
  expect(exported.criteria).toEqual(project.criteria);
  expect(exported.settings).toEqual(project.settings);
  expect(exported.facilities.map((f: {mast: number}) => f.mast)).toEqual([2, 2, which === "before" ? 2 : 10]);
  expect(exported.report).toBeNull();
});

it("rejects ID collisions and conflicting criteria without replacing an open layout or changing the clock", async () => {
  render(<BasePlanner {...props}/>);
  await open(demo());
  expect(screen.getByRole("button", { name: /Remove Habitat/ })).toBeTruthy();
  const before = localStorage.getItem(key), state = useStore.getState();
  const bad = demo("after");
  bad.start += 86400000;
  bad.settings.loadKW = 12;
  bad.facilities[1].id = " " + bad.facilities[0].id;
  await open(bad);
  expect(screen.getByText(/Duplicate facility ID/)).toBeTruthy();
  expect(localStorage.getItem(key)).toBe(before);
  expect(useStore.getState()).toBe(state);
  const mixed = demo("after");
  mixed.criteria.criteria = { minSunFrac: 0.9, earthMaskDeg: 4 };
  await open(mixed);
  expect(screen.getByText("Invalid project time or criteria")).toBeTruthy();
  expect(localStorage.getItem(key)).toBe(before);
  expect(useStore.getState()).toBe(state);
});

it("recovers an older nested spatial file, and still reads a v1 layout", async () => {
  render(<BasePlanner {...props}/>);
  const j = demo();
  j.criteria = { criteria: { minSunFrac: 0.4, earthMaskDeg: 3 }, observerM: 7 };
  await open(j);
  expect(useStore.getState().criteria).toEqual(j.criteria.criteria);
  expect(useStore.getState().observerM).toBe(7);
  const next = demo("after");
  const state = useStore.getState();
  await open({schema: "lunar-base-1", facilities: next.facilities, settings: next.settings});
  expect(JSON.parse(localStorage.getItem(key)!).facilities[2].mast).toBe(10);
  expect(useStore.getState()).toBe(state);
});

it("does not load or overwrite a local draft with duplicate IDs on mount", () => {
  const draft = demo();
  draft.facilities[2].id = draft.facilities[1].id;
  localStorage.setItem(key, JSON.stringify(draft));
  render(<BasePlanner {...props}/>);
  expect(screen.getByRole("alert").textContent).toMatch(/Duplicate facility ID/);
  expect(screen.queryByRole("button", { name: /Remove Habitat/ })).toBeNull();
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual(draft);
});
