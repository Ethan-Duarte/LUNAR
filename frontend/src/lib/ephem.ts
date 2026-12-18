import {readAsset} from '../lib/assets'
/** LUNAR sky-table evaluator. Newly implemented interpolation and ENU projection.
 * The binary ephemeris is generated directly from NAIF kernels by build_browser_ephemeris.py.
 * NASA SPICE: https://naif.jpl.nasa.gov/naif/documentation.html */
import {localFrame,sitePosKm,azEl,norm,R2D,SUN_RADIUS_KM,EARTH_RADIUS_KM,type Vec3} from './geo'
export interface EphemerisProvenance {
 frame:string|null; abcorr:string|null; kernelSha256:Record<string,string>|null;
 kernelHashStatus:'not-provided'|'provided-unverified'|'invalid';
}
export interface Ephem {t0Ms:number;stepS:number;count:number;data:Float32Array;kernels:string[];provenance?:EphemerisProvenance}
export function readEphemerisProvenance(value:unknown):EphemerisProvenance{
 const m=value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:{};
 const text=(key:string)=>typeof m[key]==='string'&&(m[key] as string).trim()?(m[key] as string).trim():null;
 const hashes=m.kernel_sha256;
 const object=hashes&&typeof hashes==='object'&&!Array.isArray(hashes)?hashes as Record<string,unknown>:null;
 const entries=object?Object.entries(object):[];
 const valid=entries.length>0&&entries.every(([name,hash])=>name.length>0&&typeof hash==='string'&&/^[a-fA-F0-9]{64}$/.test(hash));
 return {frame:text('frame'),abcorr:text('abcorr'),kernelSha256:valid?Object.fromEntries(entries) as Record<string,string>:null,
   kernelHashStatus:hashes===undefined||hashes===null||object&&entries.length===0?'not-provided':valid?'provided-unverified':'invalid'};
}
export interface BodyVectors {sun:Vec3;earth:Vec3}
export interface BodySky {az:number;el:number;radius:number;distKm:number}
export interface Sky {sun:BodySky;earth:BodySky}
export function ephemStartMs(table:Ephem){return table.t0Ms}
export function ephemEndMs(table:Pick<Ephem,'t0Ms'|'stepS'|'count'>){return table.t0Ms+1000*table.stepS*(table.count-1)}
export function clockRange(table:Pick<Ephem,'t0Ms'|'stepS'|'count'>):[number,number]{return [table.t0Ms+259200000,ephemEndMs(table)-5270400000]}
/** Structural checks only. Keep supplied values; do not repair or certify geometry. */
function validateEphemerisRecords(data:Float32Array) {
 const channels=['sun_x','sun_y','sun_z','sun_dist_km','earth_x','earth_y','earth_z','earth_dist_km'];
 for(let i=0;i<data.length;i+=8){
  const record=i/8;
  for(let c=0;c<8;c++)if(!Number.isFinite(data[i+c]))
   throw Error(`Invalid ephemeris record ${record}, channel ${channels[c]}: expected finite value`);
  for(const offset of [0,4]){
   if(data[i+offset+3]<=0)
    throw Error(`Invalid ephemeris record ${record}, channel ${channels[offset+3]}: expected positive distance`);
   if(Math.hypot(data[i+offset],data[i+offset+1],data[i+offset+2])===0)
    throw Error(`Invalid ephemeris record ${record}, ${offset===0?'Sun':'Earth'} direction: zero vector`);
  }
 }
}
export async function loadEphem(root:string):Promise<Ephem>{
 const responses=await Promise.all(['json','bin'].map(extension=>readAsset(root+'ephem/ephem.'+extension)))
 if(responses.some(response=>response.ok===false))throw Error('Ephemeris download failed')
 const metadata=await responses[0].json();
 if(!metadata||typeof metadata!=='object'||Array.isArray(metadata)||
    typeof metadata.t0_utc!=='string'||!/^(?:\d{4}|[+-]\d{6})-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|\+00:00)$/i.test(metadata.t0_utc)||
    typeof metadata.step_s!=='number'||!Number.isFinite(metadata.step_s)||metadata.step_s<=0||
    !Number.isSafeInteger(metadata.count)||metadata.count<2||!Number.isSafeInteger(metadata.count*32))
  throw Error('Invalid ephemeris timing metadata; expected explicit UTC, finite positive step and integral sample count');
 // Normalise permitted fractional formatting before the standard Date parser.
 const canonical=metadata.t0_utc.replace(/\+00:00$/i,'Z').replace(/z$/i,'Z').replace(/(?:\.(\d{1,3}))?Z$/,(_:string,fraction:string|undefined)=>'.'+(fraction??'').padEnd(3,'0')+'Z');
 const timing={t0Ms:Date.parse(canonical),stepS:metadata.step_s,count:metadata.count};
 const end=ephemEndMs(timing),[lo,hi]=clockRange(timing);
 const date=(v:number)=>Number.isFinite(v)&&Math.abs(v)<=8.64e15;
 if(!date(timing.t0Ms)||!date(end)||end<=timing.t0Ms)
  throw Error('Invalid ephemeris timing metadata; unsupported UTC endpoints or non-positive span');
 // Do not silently normalise impossible calendar dates or discard sub-ms precision.
 if(new Date(timing.t0Ms).toISOString()!==canonical)
  throw Error('Invalid ephemeris timing metadata; UTC calendar date is not canonical');
 if(!date(lo)||!date(hi)||lo>hi)
  throw Error('Ephemeris has no supported viewer clock interval under the existing date margins');
 const buffer=await responses[1].arrayBuffer();
 if(buffer.byteLength!==32*timing.count)throw Error('Invalid ephemeris binary length; expected eight Float32 values per sample');
 const data=new Float32Array(buffer);
 validateEphemerisRecords(data);
 const table:Ephem={...timing,data,kernels:metadata.kernels??[],provenance:readEphemerisProvenance(metadata)};
 return table
}
export function bodyVectors(table:Ephem,utc:number):BodyVectors{
 const sample=Math.max(0,Math.min(table.count-1,(utc-table.t0Ms)/(table.stepS*1000)))
 const left=Math.min(table.count-2,Math.floor(sample)),fraction=sample-left
 const record=Array.from({length:8},(_,channel)=>table.data[left*8+channel]*(1-fraction)+table.data[(left+1)*8+channel]*fraction)
 const reconstruct=(offset:number):Vec3=>{
  const direction=record.slice(offset,offset+3),scale=record[offset+3]/Math.hypot(...direction)
  return direction.map(component=>component*scale) as Vec3
 }
 return {sun:reconstruct(0),earth:reconstruct(4)}
}
export function skyAt(table:Ephem,utc:number,latitude:number,longitude:number,heightMetres:number):Sky{
 const centres=bodyVectors(table,utc),observer=sitePosKm(latitude,longitude,heightMetres),rotation=localFrame(latitude,longitude)
 const project=(centre:Vec3,physicalRadius:number):BodySky=>{
  const relative=centre.map((coordinate,i)=>coordinate-observer[i]) as Vec3,distance=norm(relative)
  return {...azEl(relative,rotation),distKm:distance,radius:R2D*Math.asin(physicalRadius/distance)}
 }
 return {sun:project(centres.sun,SUN_RADIUS_KM),earth:project(centres.earth,EARTH_RADIUS_KM)}
}
