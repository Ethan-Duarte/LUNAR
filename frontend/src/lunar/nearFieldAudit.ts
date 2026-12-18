/** Diagnostic-only skyline sensitivity, not a change to production ray sampling.
 * The20m case retains the exact production distances.5/10m add subpixel rays;
 *40m removes only the first20m ray. More sampling is not higher terrain resolution.
 */
import {localFrame,type Vec3} from '../lib/geo';
import {sourceHeight,type HeightSource,type Terrain} from '../lib/terrain';
import type {Horizon,HorizonOptions} from '../lib/horizon';
const degrees=180/Math.PI;
function diagnosticDistanceGrid(radius:number,maximum:number,minimum:number){
 const distances:number[]=[],cosines:number[]=[],sines:number[]=[];
 for(let m=minimum;m<20&&m<=maximum;m+=5)distances.push(m);
 for(let m=20;m<=maximum;m+=Math.max(20,m*.002))if(m>=minimum)distances.push(m);
 for(const m of distances){cosines.push(Math.cos(m/radius));sines.push(Math.sin(m/radius))}
 return {distances,cosines,sines};
}
export function nearFieldDiagnosticHorizon(input:Terrain|HeightSource,latitude:number,longitude:number,options:HorizonOptions&{minimumDistanceM?:number}={}):Horizon{
 const source:HeightSource='terrains' in input?input:{terrains:[input],global:null}
 const height=options.observerHeightM??2,step=options.azStepDeg??.5
 if(!(step>0)||!Number.isFinite(step))throw Error('Azimuth step must be positive')
 const minimum=options.minimumDistanceM??20
 if(![5,10,20,40].includes(minimum)||!Number.isFinite(height)||height<0||height>100)throw Error('Invalid near-field diagnostic options')
 const basis=localFrame(latitude,longitude),radius=source.terrains[0]?.radiusM??1737400
 const terrainHeight=sourceHeight(source,...basis.u),eyeRadius=radius+(Number.isFinite(terrainHeight)?terrainHeight:0)+height
 const profile:Horizon={lat:latitude,lon:longitude,observerHeightM:height,azStepDeg:step,elevDeg:new Float32Array(Math.round(360/step)),distKm:new Float32Array(Math.round(360/step))}
 const path=diagnosticDistanceGrid(radius,(options.maxRangeKm??300)*1000,minimum)
 for(let bearing=0;bearing<profile.elevDeg.length;bearing++){
  const angle=bearing*step/degrees,across=Math.sin(angle),along=Math.cos(angle)
  const tangent:Vec3=[0,1,2].map(axis=>basis.e[axis]*across+basis.n[axis]*along) as Vec3
  let highest=-Infinity,atMetres=0,hasSamples=false
  for(let index=0;index<path.distances.length;index++){
   const c=path.cosines[index],s=path.sines[index]
   const measurement=sourceHeight(source,basis.u[0]*c+tangent[0]*s,basis.u[1]*c+tangent[1]*s,basis.u[2]*c+tangent[2]*s)
   if(!Number.isFinite(measurement)){if(hasSamples)break;continue}
   hasSamples=true
   const radial=radius+measurement,vertical=radial*c-eyeRadius,horizontal=radial*s
   const candidate=Math.atan2(vertical,horizontal)
   if(candidate>highest){highest=candidate;atMetres=path.distances[index]}
  }
  profile.elevDeg[bearing]=degrees*(hasSamples?highest:-Math.acos(Math.min(1,radius/eyeRadius)))
  profile.distKm[bearing]=atMetres*.001
 }
 return profile
}
