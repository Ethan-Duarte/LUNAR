// Run 45 spatial demos nested the criteria inside the full assumptions object.
// Accept that one legacy shape, but never choose between competing thresholds.
export function baseProjectCriteria(value: unknown) {
  const invalid = () => Error("Invalid project time or criteria");
  if (!value || typeof value !== "object" || Array.isArray(value)) throw invalid();
  const outer = value as Record<string, unknown>;
  const observerM = outer.observerM;
  let fields = outer;
  if ("criteria" in outer) {
    const inner = outer.criteria;
    if ("earthMaskDeg" in outer || "minSunFrac" in outer ||
        !inner || typeof inner !== "object" || Array.isArray(inner) ||
        "criteria" in inner || "observerM" in inner) throw invalid();
    fields = inner as Record<string, unknown>;
  }
  const { minSunFrac, earthMaskDeg } = fields;
  if (
    typeof minSunFrac !== "number" || !Number.isFinite(minSunFrac) || minSunFrac < 0 || minSunFrac > 1 ||
    typeof earthMaskDeg !== "number" || !Number.isFinite(earthMaskDeg) || earthMaskDeg < 0 || earthMaskDeg > 15 ||
    (observerM !== undefined &&
      (typeof observerM !== "number" || !Number.isFinite(observerM) || observerM < 0 || observerM > 100))
  ) throw invalid();
  return { minSunFrac, earthMaskDeg, observerM };
}

// Original LUNAR portable observation-project validation. Validate before mutating live state.
export function observationProject(value: unknown) {
  const j = value as {
    schema?: string;
    pins?: { lat: number; lon: number; label?: string }[];
    time?: number;
    windowStart?: number;
    activeIndex?: number;
    observer?: number;
    criteria?: { minSunFrac: number; earthMaskDeg: number };
    quality?: string;
    layer?: string;
  };
  if (
    j?.schema !== "lunar-project-1" ||
    !Array.isArray(j.pins) ||
    j.pins.length > 3 ||
    !Number.isFinite(j.time) ||
    (j.windowStart !== undefined && !Number.isFinite(j.windowStart)) ||
    (j.activeIndex !== undefined && (!Number.isInteger(j.activeIndex) || j.activeIndex < 0 || j.activeIndex >= j.pins.length)) ||
    j.pins.some((p) => !p || !Number.isFinite(p.lat + p.lon) || Math.abs(p.lat) > 90)
  )
    throw Error("Not a valid LUNAR observation project");
  if (
    !Number.isFinite(j.observer) ||
    j.observer! < 0 ||
    j.observer! > 100 ||
    !j.criteria ||
    !Number.isFinite(j.criteria.minSunFrac + j.criteria.earthMaskDeg) ||
    j.criteria.minSunFrac < 0 ||
    j.criteria.minSunFrac > 1 ||
    j.criteria.earthMaskDeg < 0 ||
    j.criteria.earthMaskDeg > 15
  )
    throw Error("Invalid saved scientific assumptions");
  if (
    !["low", "medium", "high"].includes(j.quality ?? "") ||
    ![
      "natural",
      "elevation",
      "slope",
      "sunavg",
      "earthavg",
      "psr",
      "finder",
    ].includes(j.layer ?? "")
  )
    throw Error("Invalid saved display settings");
  return {
    ...j,
    pins: j.pins.map((p) => ({
      ...p,
      label: String(p.label ?? "Observation point").slice(0, 80),
    })),
    time: j.time!,
    observer: j.observer!,
    criteria: j.criteria,
    quality: j.quality as "low" | "medium" | "high",
    layer: j.layer as
      | "natural"
      | "elevation"
      | "slope"
      | "sunavg"
      | "earthavg"
      | "psr"
      | "finder",
  };
}
