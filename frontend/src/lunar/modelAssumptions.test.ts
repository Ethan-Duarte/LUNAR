import { afterEach, expect, it, vi } from 'vitest';
import { loadEphem, readEphemerisProvenance, type Ephem } from '../lib/ephem';
import { browserModelAssumptions } from './modelAssumptions';
import { EARTH_RADIUS_KM, SUN_RADIUS_KM, R_KM } from '../lib/geo';
const basic:Ephem={t0Ms:0,stepS:3600,count:2,data:new Float32Array(16),kernels:['synthetic']};
afterEach(()=>vi.unstubAllGlobals());
it('uses the actual browser constants and marks legacy metadata unknown',()=>{
 const r=browserModelAssumptions(basic);
 expect(r.bodyRadiiKm).toEqual({earth:EARTH_RADIUS_KM,sun:SUN_RADIUS_KM,moonReference:R_KM});
 expect(r.ephemeris.frameFromMetadata).toBeNull();
 expect(r.ephemeris.aberrationCorrectionFromMetadata).toBeNull();
 expect(r.ephemeris.kernelHashStatus).toBe('not-provided');
});
it('preserves declarations without claiming verification',()=>{
 const p=readEphemerisProvenance({frame:'MOON_ME_DE440_ME421',abcorr:'LT+S',kernel_sha256:{'de440s.bsp':'a'.repeat(64)}});
 const r=browserModelAssumptions({...basic,provenance:p});
 expect(r.ephemeris.frameFromMetadata).toBe('MOON_ME_DE440_ME421');
 expect(r.ephemeris.kernelHashStatus).toBe('provided-unverified');
 expect(r.ephemeris.kernelSha256FromMetadata).toEqual({'de440s.bsp':'a'.repeat(64)});
 p.kernelSha256!['de440s.bsp']='b'.repeat(64);
 expect(r.ephemeris.kernelSha256FromMetadata!['de440s.bsp']).toBe('a'.repeat(64));
});
it.each([[],null,{frame:42,abcorr:''}])('does not guess metadata for %j',value=>{
 const p=readEphemerisProvenance(value);expect(p.frame).toBeNull();expect(p.abcorr).toBeNull();
});
it.each(['bad',{file:'abc'},['a'.repeat(64)]])('flags malformed kernel hashes %j',hashes=>{
 const p=readEphemerisProvenance({kernel_sha256:hashes});expect(p.kernelHashStatus).toBe('invalid');expect(p.kernelSha256).toBeNull();
});
it('the production loader carries metadata through the fetch/binary workflow',async()=>{
 vi.stubGlobal('fetch',vi.fn(async(url:string)=>url.endsWith('.json')?
  {json:async()=>({t0_utc:'2026-11-14T00:00:00Z',step_s:86400,count:65,kernels:['fixture'],frame:'DECLARED_FIXTURE',abcorr:'NONE'})}:
  {arrayBuffer:async()=>Float32Array.from({length:65*8},(_,i)=>[1,0,0,149600000,0,1,0,384400][i%8]).buffer}));
 const ephem=await loadEphem('/fixture/');
 expect(ephem.provenance?.frame).toBe('DECLARED_FIXTURE');
 expect(ephem.provenance?.abcorr).toBe('NONE');expect(ephem.data.length).toBe(65*8);
});
