// Original LUNAR base-layout screening. No vehicle, plume or RF-link-budget model.
import { R_KM, sitePosKm, upVector } from "../lib/geo";
import { sourceHeight, type HeightSource } from "../lib/terrain";
export type Role = "habitat" | "power" | "resource" | "relay" | "landing";
export interface Facility {
  id: string;
  name: string;
  role: Role;
  lat: number;
  lon: number;
  mast: number;
  areaM2?: number;
  loadKW?: number;
  fixed?: boolean;
}

// A graph node is keyed by ID, even when two facilities share a location.
// Compare trimmed, canonically equivalent IDs without rewriting stored keys.
export function validateFacilityIds(facilities: readonly Facility[]) {
  if (!Array.isArray(facilities)) throw Error("Invalid facilities");
  const seen = new Set<string>();
  for (const f of facilities) {
    const key = typeof f?.id === "string" ? f.id.trim().normalize("NFC") : "";
    if (!key) throw Error("Each facility needs a non-empty text ID.");
    if (seen.has(key)) throw Error("Duplicate facility ID. Give each facility a unique ID.");
    seen.add(key);
  }
}

// Use the same canonical IDs as validateFacilityIds and a locale-independent
// order. The first habitat in this order anchors the shared cable model.
export function facilityOrder(a: Facility, b: Facility) {
  const left = a.id.trim().normalize("NFC"), right = b.id.trim().normalize("NFC");
  return left < right ? -1 : left > right ? 1 : 0;
}

export function primaryHabitat(facilities: readonly Facility[]) {
  return facilities.filter(f => f.role === "habitat").sort(facilityOrder)[0];
}

export function distanceKm(
  a: Pick<Facility, "lat" | "lon">,
  b: Pick<Facility, "lat" | "lon">,
) {
  const u = upVector(a.lat, a.lon),
    v = upVector(b.lat, b.lon);
  return (
    R_KM *
    Math.atan2(
      Math.hypot(
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ),
      u[0] * v[0] + u[1] * v[1] + u[2] * v[2],
    )
  );
}
export function layoutGeometry(
  f: Facility[],
  maxLinkKm: number,
  exclusionKm: number,
) {
  validateFacilityIds(f);
  const edges = f
    .flatMap((a, i) =>
      f.slice(i + 1).map((b) => ({ a: a.id, b: b.id, km: distanceKm(a, b) })),
    )
    .sort((a, b) => a.km - b.km);
  const parent = new Map(f.map((x) => [x.id, x.id]));
  const find = (x: string): string => {
    let p = parent.get(x)!;
    while (p !== parent.get(p)) p = parent.get(p)!;
    return p;
  };
  const tree: typeof edges = [];
  for (const e of edges) {
    const a = find(e.a),
      b = find(e.b);
    if (a !== b) {
      parent.set(a, b);
      tree.push(e);
    }
  }
  const conflicts = edges.filter((e) => {
    const a = f.find((x) => x.id === e.a)!,
      b = f.find((x) => x.id === e.b)!;
    return (
      ((a.role === "landing" && b.role === "habitat") ||
        (b.role === "landing" && a.role === "habitat")) &&
      e.km < exclusionKm
    );
  });
  return {
    edges,
    tree,
    totalKm: tree.reduce((n, e) => n + e.km, 0),
    maxSpanKm: edges.at(-1)?.km ?? 0,
    connected: f.length > 0 && tree.every((e) => e.km <= maxLinkKm),
    conflicts,
  };
}
export interface ClearanceSampling {
  method: "nested-chord-1";
  coarseStepM: number;
  stepM: number;
  coarseMinM: number | null;
  refinedMinM: number | null;
  issue: "sign-change" | "missing-terrain" | "step-limit" | null;
}

export function lineOfSight(
  a: Facility,
  b: Facility,
  source: HeightSource | ((lat: number, lon: number) => HeightSource),
) {
  const terrainAt = (lat: number, lon: number) =>
    typeof source === "function" ? source(lat, lon) : source;
  const pos = (f: Facility) => {
    if (!Number.isFinite(f.mast) || f.mast < 0) return null;
    const u = upVector(f.lat, f.lon),
      h = sourceHeight(terrainAt(f.lat, f.lon), ...u);
    if (!Number.isFinite(h)) return null;
    const point = sitePosKm(f.lat, f.lon, h + f.mast);
    return point.every(Number.isFinite) ? point : null;
  };
  const p = pos(a),
    q = pos(b);
  if (!p || !q)
    return { status: "unknown" as const, minClearanceM: null, samples: 0 };
  const length = Math.hypot(...p.map((v, i) => q[i] - v));
  // Exact coincidence has no open segment on which to sample terrain. Treat it
  // as local geometry after validating both endpoints. This is not an RF model
  // or a tolerance for negative clearance on any nonzero segment.
  if (length === 0)
    return { status: "clear" as const, pathKind: "coincident" as const, minClearanceM: null, samples: 0 };
  // Use the same arithmetic in either endpoint order, including grazing links.
  const reverse = p[0] > q[0] || (p[0] === q[0] &&
    (p[1] > q[1] || (p[1] === q[1] && p[2] > q[2])));
  const [from, to] = reverse ? [q, p] : [p, q];
  const coarse = Math.min(10000, Math.max(2, Math.ceil(length / 0.02)));
  // Retain every original interior sample, adding up to nine per interval.
  // This limits interpolation spacing, never the source DEM's uncertainty.
  const subdivisions = Math.min(10, Math.max(1, Math.ceil(length * 500 / coarse)));
  const steps = coarse * subdivisions;
  const coarseStepM = length * 1000 / coarse, stepM = length * 1000 / steps;
  let coarseMin = Infinity, min = Infinity, missing = false, coarseMissing = false;
  for (let i = 1; i < steps; i++) {
    const t = i / steps,
      x = from[0] + (to[0] - from[0]) * t,
      y = from[1] + (to[1] - from[1]) * t,
      z = from[2] + (to[2] - from[2]) * t,
      r = Math.hypot(x, y, z);
    const grid = typeof source === "function" ?
      source(Math.atan2(z, Math.hypot(x,y))*180/Math.PI, Math.atan2(y,x)*180/Math.PI) : source;
    const h = r > 0 ? sourceHeight(grid, x/r, y/r, z/r) : NaN;
    const original = i % subdivisions === 0;
    if (!Number.isFinite(h)) {
      missing = true;
      if (original) coarseMissing = true;
      continue;
    }
    const clearance = (r - R_KM) * 1000 - h;
    if (original) coarseMin = Math.min(coarseMin, clearance);
    min = Math.min(min, clearance);
  }
  const sampling: ClearanceSampling = {
    method: "nested-chord-1", coarseStepM, stepM,
    coarseMinM: coarseMissing ? null : coarseMin,
    refinedMinM: missing ? null : min,
    issue: missing ? "missing-terrain" :
      coarseMin >= 0 && min < 0 ? "sign-change" :
      min >= 0 && length > 200 ? "step-limit" : null,
  };
  // A disputed clear path must not carry electrical power or relay traffic.
  return {
    status: sampling.issue ? ("unknown" as const) : min < 0 ? ("blocked" as const) : ("clear" as const),
    minClearanceM: sampling.issue ? null : min,
    samples: steps - 1,
    sampling,
  };
}
export function simultaneous(flags: boolean[][]) {
  if (!flags.length || !flags[0].length) return null;
  const n = flags[0].length;
  if (flags.some((f) => f.length !== n))
    throw Error("Availability arrays must share sample times");
  let both = 0;
  for (let i = 0; i < n; i++) if (flags.every((a) => a[i])) both++;
  return both / n;
}
