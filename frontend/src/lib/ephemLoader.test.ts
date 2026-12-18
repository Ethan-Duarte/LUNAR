// @vitest-environment happy-dom
import {it,expect,vi,afterEach} from 'vitest';
import {readFileSync} from 'node:fs';
import {loadEphem,clockRange,bodyVectors} from './ephem';
import {useStore} from '../store';
const original=useStore.getState();
const validRecords=(count:number)=>Float32Array.from({length:count*8},(_,i)=>[1,0,0,149600000,0,1,0,384400][i%8]);
const metadata=()=>({t0_utc:'2026-01-01T00:00:00Z',step_s:86400,count:101,kernels:['fixture'],frame:'DECLARED_FIXTURE',abcorr:'NONE'});
function serve(m:unknown,buffer:ArrayBuffer=validRecords(101).buffer){
 const binary=vi.fn(async()=>buffer);
 const fetch=vi.fn(async(url:string)=>url.endsWith('.json')?{ok:true,json:async()=>m}:{ok:true,arrayBuffer:binary});
 vi.stubGlobal('fetch',fetch);return {binary,fetch};
}
afterEach(()=>{vi.unstubAllGlobals();useStore.setState(original,true)});
it('loads exact binary values and metadata before allowing the application clock installation',async()=>{
 const values=Float32Array.from({length:101*8},(_,i)=>i+.5),before=values.slice();const {fetch}=serve(metadata(),values.buffer);
 const table=await loadEphem('/fixture/');
 expect(fetch.mock.calls.map(c=>c[0])).toEqual(['/fixture/ephem/ephem.json','/fixture/ephem/ephem.bin']);
 expect(table.data).toEqual(before);expect(values).toEqual(before);expect(table.provenance?.frame).toBe('DECLARED_FIXTURE');
 useStore.getState().setTimeRange(clockRange(table));expect(useStore.getState().timeRange).toEqual([Date.parse('2026-01-04T00:00:00Z'),Date.parse('2026-02-09T00:00:00Z')]);
});
it.each([null,[],{}, {...metadata(),t0_utc:2026},{...metadata(),t0_utc:'2026-01-01T00:00:00'}, {...metadata(),t0_utc:'badZ'},{...metadata(),t0_utc:'2026-02-30T00:00:00Z'},{...metadata(),t0_utc:'Jan 1 2026Z'},{...metadata(),t0_utc:'2026-01-01T00:00:00.1234Z'},
 {...metadata(),step_s:'86400'},{...metadata(),step_s:Infinity},{...metadata(),step_s:NaN},{...metadata(),step_s:0},{...metadata(),step_s:-1},
 {...metadata(),count:'101'},{...metadata(),count:2.5},{...metadata(),count:1},{...metadata(),count:Infinity},{...metadata(),count:2**53}
])('rejects malformed timing before reading binary data: %j',async(m)=>{
 const {binary}=serve(m);await expect(loadEphem('/fixture/')).rejects.toThrow(/Invalid ephemeris timing metadata/);expect(binary).not.toHaveBeenCalled();
});
it.each([
 {...metadata(),t0_utc:'+275760-09-13T00:00:00.000Z',count:2},
 {...metadata(),step_s:Number.MAX_VALUE,count:2},
 {...metadata(),step_s:1e-30,count:2}
])('rejects overflowing or unrepresentable raw spans: %j',async(m)=>{
 serve(m);await expect(loadEphem('/fixture/')).rejects.toThrow(/Invalid ephemeris timing metadata/);
});
it('rejects short raw coverage without installing reversed bounds or changing playback',async()=>{
 serve({...metadata(),step_s:3600,count:2},new ArrayBuffer(64));
 useStore.setState({timeRange:[10,20],tMs:15,playing:true});const before=useStore.getState();const installed=vi.fn();
 await expect(loadEphem('/fixture/').then(t=>{installed();useStore.getState().setTimeRange(clockRange(t))})).rejects.toThrow(/no supported viewer clock interval/);
 expect(installed).not.toHaveBeenCalled();expect(useStore.getState()).toBe(before);
});
it('preserves the inclusive single-instant viewer range rather than relaxing the margins',async()=>{
 serve({...metadata(),count:65},validRecords(65).buffer);const table=await loadEphem('/fixture/');const [lo,hi]=clockRange(table);expect(lo).toBe(hi);
});
it.each([0,1,31,101*32-4,101*32+4])('rejects binary byte length %i before Float32 construction',async(bytes)=>{
 serve(metadata(),new ArrayBuffer(bytes));await expect(loadEphem('/fixture/')).rejects.toThrow(/Invalid ephemeris binary length/);
});
it.each(['2026-01-01T00:00:00+00:00','2026-01-01T00:00:00.0Z','2026-01-01T00:00:00.00Z','2026-01-01T00:00:00.000Z'])('accepts explicit UTC and lossless millisecond formatting: %s',async(t0_utc)=>{
 serve({...metadata(),t0_utc});expect((await loadEphem('/fixture/')).t0Ms).toBe(Date.parse('2026-01-01T00:00:00Z'));
});
it('rejects failed downloads and does not install a table',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>({ok:false})));await expect(loadEphem('/fixture/')).rejects.toThrow(/Ephemeris download failed/);
});
it('loads the actual shipped metadata and vector bytes without changing endpoint geometry',async()=>{
 const m=JSON.parse(readFileSync('public/data/ephem/ephem.json','utf8')),bytes=readFileSync('public/data/ephem/ephem.bin');
 const buffer=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer;serve(m,buffer);
 const table=await loadEphem('/data/');expect(table.count).toBe(105193);expect(table.data.length).toBe(8*m.count);
 expect(clockRange(table)).toEqual([Date.parse('2024-01-04T00:00:00Z'),Date.parse('2035-11-01T00:00:00Z')]);
 const first=bodyVectors(table,table.t0Ms),last=bodyVectors(table,Date.parse('2036-01-01T00:00:00Z'));
 expect([...first.sun,...first.earth,...last.sun,...last.earth].every(Number.isFinite)).toBe(true);
 expect(table.data).toEqual(new Float32Array(buffer));expect(table.provenance?.kernelHashStatus).toBe('provided-unverified');
});

it.each([NaN,Infinity,-Infinity])('rejects nonfinite value %s at every channel and across the table',async(value)=>{
 const channels=['sun_x','sun_y','sun_z','sun_dist_km','earth_x','earth_y','earth_z','earth_dist_km'];
 for(const record of [0,50,100])for(let channel=0;channel<8;channel++){
  const data=validRecords(101);data[record*8+channel]=value;serve(metadata(),data.buffer);
  await expect(loadEphem('/fixture/')).rejects.toThrow(`record ${record}, channel ${channels[channel]}: expected finite value`);
 }
});
it.each([0,-0,-1])('rejects nonpositive distance %s for both bodies',async(value)=>{
 for(const [offset,name] of [[3,'sun_dist_km'],[7,'earth_dist_km']] as const){
  const data=validRecords(101);data[50*8+offset]=value;serve(metadata(),data.buffer);
  await expect(loadEphem('/fixture/')).rejects.toThrow(`record 50, channel ${name}: expected positive distance`);
 }
});
it('rejects zero directions including signed zeros without altering the supplied bytes',async()=>{
 for(const record of [0,50,100])for(const offset of [0,4]){
  const data=validRecords(101);data.set([0,-0,0],record*8+offset);const before=new Uint8Array(data.buffer).slice();serve(metadata(),data.buffer);
  await expect(loadEphem('/fixture/')).rejects.toThrow(`record ${record}, ${offset===0?'Sun':'Earth'} direction: zero vector`);
  expect(new Uint8Array(data.buffer)).toEqual(before);
 }
});
it('retains finite nonzero scaled directions rather than imposing an arbitrary unit-norm tolerance',async()=>{
 const data=validRecords(101);data[0]=1e-40;data[4]=3e38;data[5]=2e38;const before=new Uint8Array(data.buffer).slice();serve(metadata(),data.buffer);
 const t=await loadEphem('/fixture/');expect(new Uint8Array(t.data.buffer)).toEqual(before);expect([...bodyVectors(t,t.t0Ms).sun,...bodyVectors(t,t.t0Ms).earth].every(Number.isFinite)).toBe(true);
});
it('does not install a table or change playback after corrupt content rejects',async()=>{
 const data=validRecords(101);data[100*8+7]=NaN;serve(metadata(),data.buffer);useStore.setState({timeRange:[10,20],tMs:15,playing:true});const before=useStore.getState();
 await expect(loadEphem('/fixture/').then(t=>useStore.getState().setTimeRange(clockRange(t)))).rejects.toThrow(/record 100, channel earth_dist_km/);
 expect(useStore.getState()).toBe(before);
});
