/** Detached declarations from an evaluated browser report, never live controls.
 * This is a comparison aid, not a replay bundle or compatibility certificate.
 */
import {studyTimeGrid} from './studyTime';

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}
function text(value: unknown): string | null { return typeof value === 'string' ? value : null; }
function copyRecord(value: unknown) {
  const r = record(value); return r ? structuredClone(r) : null;
}
function recordedGround(report: Record<string, unknown>, facility: Record<string, unknown>, facilities: unknown[]) {
  if (report.schema !== 'lunar-engineering-1' || typeof facility.id !== 'string' || !facility.id ||
      facilities.filter(item => record(item)?.id === facility.id).length !== 1 || !Array.isArray(report.profiles)) return null;
  const profiles = report.profiles.filter(item => record(item)?.id === facility.id);
  if (profiles.length !== 1) return null;
  const receipt = record(record(profiles[0])?.skylineEvidence), site = record(receipt?.site);
  if (receipt?.schema !== 'lunar-recorded-skyline-1' || !site ||
      site.lat !== facility.lat || site.lon !== facility.lon || site.observerHeightM !== facility.mast ||
      Math.abs(Number(site.lat)) > 90 || Number(site.observerHeightM) < 0 ||
      finite(receipt.azimuthStepDeg) === null || Number(receipt.azimuthStepDeg) <= 0 ||
      receipt.azimuthStepDeg !== report.azimuthStepDeg) return null;
  const settings = record(report.settings), grid = record(report.timeGrid), savedGrid = record(receipt.timeGrid);
  if (!grid || !savedGrid || typeof report.start !== 'number' || typeof settings?.days !== 'number' ||
      typeof settings.stepMinutes !== 'number') return null;
  try {
    const expected = studyTimeGrid(report.start, settings.days, settings.stepMinutes);
    if (!Object.entries(expected).every(([key, value]) => grid[key] === value && savedGrid[key] === value)) return null;
  } catch { return null; }
  return finite(site.groundHeightM);
}
export function studyEvidence(report: unknown) {
  const r = record(report); if (!r) return null;
  const timeGrid = copyRecord(r.timeGrid), settings = copyRecord(r.settings), criteria = copyRecord(r.criteria);
  const missing: string[] = [];
  const browserReport = r.schema === 'lunar-engineering-1';
  if (!browserReport) missing.push('supported browser report schema');
  for (const [name, value] of Object.entries({timeGrid,settings,criteria,ephemerisCoverage:record(r.ephemerisCoverage),modelAssumptions:record(r.modelAssumptions),provenance:record(r.provenance),terrainInputIdentity:record(r.terrainInputIdentity)}))
    if (value === null) missing.push(name);
  if (finite(r.start) === null) missing.push('start');
  const facilities = Array.isArray(r.facilities) ? r.facilities.map((value, _, all) => {
    const f = record(value);
    if (!f || ![f.lat,f.lon,f.mast].every(v => finite(v) !== null)) {
      missing.push('facility coordinates or mast height'); return { inputs: null, groundElevationM: null };
    }
    return { inputs: structuredClone(f), groundElevationM: recordedGround(r, f, all) };
  }) : null;
  if (!facilities) missing.push('facilities');
  const identity = record(r.terrainInputIdentity);
  return {
    schema: 'lunar-study-evidence-1',
    scope: 'Copied evaluated-report declarations; not a replay bundle, independent validation or full compatibility verdict',
    reportSchema: text(r.schema), model: text(r.model),
    units: browserReport ? { time: 'UTC Unix milliseconds (JavaScript Date convention); not SPICE ET/TDB',
      coordinates: 'spherical latitude / east-positive longitude in degrees',
      facilityMast: 'm above sampled terrain; stored facilities.inputs.mast',
      horizonRange: 'km', horizonAzimuthStep: 'degrees',
      settings: 'original EngineeringSettings keys and units; not converted' } : null,
    study: { startMs: finite(r.start), timeGrid },
    facilities,
    groundElevationStatus: facilities?.some(f => f.groundElevationM !== null)
      ? 'Metres in parent terrain datum from matched recorded skyline sites. Null means unavailable. No terrain resampling during export.'
      : 'No matching recorded ground elevations. No terrain resampling during export.',
    settings, criteria,
    horizon: { azimuthStepDeg: finite(r.azimuthStepDeg), maxRangeKm: finite(r.horizonRadiusKm) },
    modelAssumptions: copyRecord(r.modelAssumptions),
    provenance: copyRecord(r.provenance),
    ephemerisCoverage: copyRecord(r.ephemerisCoverage),
    runtimeTerrainIdentity: identity ? {schema:text(identity.schema),status:text(identity.status),sha256:text(identity.sha256),reason:text(identity.reason),verification:'Copied report declaration; not rehashed during export'} : null,
    missingFields: [...new Set(missing)],
    limits: ['Missing values remain unknown; this summary does not validate report declarations',
      'No original terrain bytes, ephemeris bytes or kernels are embedded',
      'Matching runtime fingerprints alone do not establish equivalent studies',
      'Terrain source frame, coverage and uncertainty require separate source evidence'],
  };
}
