// Reproduce the southern rows of Gläser et al., Table 2 (DOI 10.1016/j.pss.2017.07.006).
// This optional computation records differences. No parameters are fitted to the tabulation.
import {expect, it} from 'vitest';
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {readCurrentGlobalDem, readPatch, readPatchIndex, readPolarTerrain} from '../lib/testData';
import {patchesCovering, sourceHeight} from '../lib/terrain';
import {upVector} from '../lib/geo';
import {computeHorizon, discVisibleFraction} from '../lib/horizon';
import {skyAt} from '../lib/ephem';

const sites = [
  {name:'Connecting Ridge C1', lat:-89.4398, lon:222.83, published:[88.0, 92.1, 112]},
  {name:'Connecting Ridge C2', lat:-89.3130, lon:245.98, published:[78.1, 82.0, 165]},
  {name:'Shackleton, first Table 2 row', lat:-89.6866, lon:197.19, published:[85.5, 89.4, 66]},
  {name:'Shackleton, second Table 2 row', lat:-89.7815, lon:204.70, published:[82.1, 89.8, 65]},
];
const digest = (data:Buffer) => createHash('sha256').update(data).digest('hex');

it.skipIf(!process.env.LUNAR_POLAR_EPHEM)('compares four published two-metre sites over 2017–2037', () => {
  const dir = process.env.LUNAR_POLAR_EPHEM!;
  const meta = JSON.parse(readFileSync(join(dir,'ephem.json'),'utf8'));
  const raw = readFileSync(join(dir,'ephem.bin'));
  const start = Date.UTC(2017,0,1), end = Date.UTC(2037,0,1), hours = (end-start)/3600000;
  expect([Date.parse(meta.t0_utc),meta.step_s,meta.count,meta.frame,meta.abcorr]).toEqual(
    [start,3600,hours+1,'MOON_ME_DE440_ME421','LT+S']);
  const official = JSON.parse(readFileSync(new URL('../../../qa/kernel_manifest.json',import.meta.url),'utf8'));
  expect(meta.kernel_sha256).toEqual(Object.fromEntries(official.kernels.map((k:{file:string;sha256:string})=>[k.file,k.sha256])));
  expect(raw.length).toBe(meta.count*32);
  const ephem = {t0Ms:start, stepS:3600, count:meta.count, kernels:meta.kernels,
    data:new Float32Array(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength))};
  const index = readPatchIndex()!, polar = readPolarTerrain(), global = readCurrentGlobalDem();
  // The default 0.5° is the project result. A separate 0.25° run changes only angular sampling.
  const options = {observerHeightM:2, azStepDeg:process.env.LUNAR_POLAR_HALF_STEP === '1' ? .25 : .5, maxRangeKm:300};
  const rows = sites.map(({name,lat,lon,published}) => {
    const patches = patchesCovering(index,lat,lon);
    const source = {terrains:[...patches.map(p=>readPatch(index,p.id)),polar],global};
    const ground = sourceHeight(source,...upVector(lat,lon));
    expect(Number.isFinite(ground)).toBe(true);
    const horizon = computeHorizon(source,lat,lon,options);
    let sum=0, visible=0, dark=0, longest=0, endIndex=-1;
    for(let i=0;i<hours;i++){
      const sun = skyAt(ephem,start+i*3600000,lat,lon,ground+options.observerHeightM).sun;
      const part = discVisibleFraction(horizon,sun.az,sun.el,sun.radius);
      if (!Number.isFinite(part) || part<0 || part>1) throw Error('Invalid Sun fraction at hour '+i);
      sum+=part;
      if (part>0) { visible++; dark=0; }
      else { dark++; if(dark>longest){longest=dark;endIndex=i;} }
    }
    const modeled = [100*sum/hours,100*visible/hours,longest];
    // Retain every skyline knot used to interpolate across the disc at each edge.
    const contactSamples = [endIndex-longest, endIndex-longest+1, endIndex, endIndex+1]
      .filter(i=>i>=0 && i<hours && longest>0)
      .map(i=>{
        const time = start+i*3600000;
        const sun = skyAt(ephem,time,lat,lon,ground+options.observerHeightM).sun;
        const spread = sun.radius / Math.cos(sun.el*Math.PI/180);
        const first = Math.floor((sun.az-spread)/options.azStepDeg);
        const last = Math.ceil((sun.az+spread)/options.azStepDeg);
        const knots = [];
        for(let n=first;n<=last;n++){
          const k = (n%horizon.elevDeg.length+horizon.elevDeg.length)%horizon.elevDeg.length;
          knots.push({azDeg:k*options.azStepDeg,horizonDeg:horizon.elevDeg[k],limitingRangeKm:horizon.distKm[k]});
        }
        return {utc:new Date(time).toISOString(),sunAzDeg:sun.az,sunElDeg:sun.el,sunRadiusDeg:sun.radius,
          visibleFraction:discVisibleFraction(horizon,sun.az,sun.el,sun.radius),knots};
      });
    return {name,lat,lon,contactSamples,groundM:ground,patches:patches.map(p=>p.id),published,modeled,
      difference:modeled.map((v,i)=>v-published[i]),
      longestDarkStartUtc:endIndex<0?null:new Date(start+(endIndex-longest+1)*3600000).toISOString()};
  });
  expect(rows).toHaveLength(4);
  const receipt = {reference:'https://doi.org/10.1016/j.pss.2017.07.006', hours,
    startUtc:new Date(start).toISOString(),endExclusiveUtc:new Date(end).toISOString(),
    columns:['mean visible solar disc (%)','hourly samples with any visible Sun (%)','longest run of fully terrain-hidden hourly samples (h)'],
    options,frame:meta.frame,abcorr:meta.abcorr,kernelSha256:meta.kernel_sha256,ephemSha256:digest(raw),rows,
    scope:'Current shipped terrain. Terrain-only solar geometry without Earth eclipses. Rounded published coordinates, different terrain processing. Hourly runs are sampled durations; no sub-hour event solving. No location search or acceptance tolerance.'};
  if(process.env.LUNAR_POLAR_OUTPUT)writeFileSync(process.env.LUNAR_POLAR_OUTPUT,JSON.stringify(receipt,null,2)+'\n');
  console.table(rows.map(({name,modeled})=>({site:name,meanPct:modeled[0],anyPct:modeled[1],longestDarkH:modeled[2]})));
},180000);
