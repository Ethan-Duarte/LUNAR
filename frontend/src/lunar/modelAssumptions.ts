import { R_KM, SUN_RADIUS_KM, EARTH_RADIUS_KM } from '../lib/geo';
import { readEphemerisProvenance, type Ephem } from '../lib/ephem';

/** Describes the executed browser model; metadata is not a validation claim. */
export function browserModelAssumptions(ephem: Ephem) {
  const p = ephem.provenance ?? readEphemerisProvenance(null);
  return {
    schema: 'lunar-browser-model-assumptions-1',
    units: { skyDistance: 'km', terrainHeight: 'm', angles: 'degrees', time: 'UTC Unix milliseconds' },
    coordinates: 'spherical latitude; east-positive longitude; local east/north/up projection',
    bodyRadiiKm: { moonReference: R_KM, sun: SUN_RADIUS_KM, earth: EARTH_RADIUS_KM },
    apparentDiscs: 'spherical uniform-brightness discs; radius = asin(bodyRadius / distance)',
    ephemeris: {
      frameFromMetadata: p.frame,
      aberrationCorrectionFromMetadata: p.abcorr,
      kernelSha256FromMetadata: p.kernelSha256 ? { ...p.kernelSha256 } : null,
      kernelHashStatus: p.kernelHashStatus,
      verification: 'input declarations, not independently verified by this report',
      interpolation: 'linear stored direction/distance interpolation; direction renormalised',
      observer: 'surface observer subtracted from Moon-centred table; no site-specific SPICE recomputation',
    },
    earthAccess: 'Earth-centre clearance against local horizon and selected mask; DSN geometry is separate',
    eclipse: 'analytic circular-disc overlap multiplied by terrain-visible Sun fraction',
    scope: 'configuration-specific screening; not mission certification',
  };
}
