import {it,expect} from 'vitest';
import {availabilityPredicates as classify} from './availabilityPredicates';
it('does not turn weak nonzero sunlight into half-disc or direct solar adequacy',()=>{
 expect(classify({terrainSunFraction:.0004,effectiveSunFraction:.0004,deliveredSolarKW:.002,demandKW:1})).toMatchObject({anyTerrainSun:true,halfTerrainSun:false,halfEffectiveSun:false,directSolarMeetsDemand:false,solarSurplusKW:-.998});
});
it('keeps half-disc and electrical thresholds independent in both directions',()=>{
 expect(classify({terrainSunFraction:.25,effectiveSunFraction:.25,deliveredSolarKW:1.3,demandKW:1})).toMatchObject({halfTerrainSun:false,directSolarMeetsDemand:true});
 expect(classify({terrainSunFraction:.75,effectiveSunFraction:.75,deliveredSolarKW:.3,demandKW:1})).toMatchObject({halfTerrainSun:true,directSolarMeetsDemand:false});
});
it('separates terrain sunlight from eclipse-affected effective sunlight',()=>{
 expect(classify({terrainSunFraction:1,effectiveSunFraction:.1,deliveredSolarKW:.5,demandKW:1})).toMatchObject({halfTerrainSun:true,halfEffectiveSun:false,directSolarMeetsDemand:false});
});
it('declares exact thresholds and zero-demand semantics without stored-energy claims',()=>{
 expect(classify({terrainSunFraction:.5,effectiveSunFraction:.5,deliveredSolarKW:1,demandKW:1})).toMatchObject({halfTerrainSun:true,halfEffectiveSun:true,directSolarMeetsDemand:true,solarSurplusKW:0});
 expect(classify({terrainSunFraction:1e-12,effectiveSunFraction:0,deliveredSolarKW:0,demandKW:0})).toMatchObject({anyTerrainSun:false,directSolarMeetsDemand:true});
});
it('fails closed for missing, nonfinite, out-of-range and negative inputs',()=>{
 const good={terrainSunFraction:1,effectiveSunFraction:1,deliveredSolarKW:1,demandKW:1};
 for(const bad of [{terrainSunFraction:NaN},{effectiveSunFraction:1.01},{deliveredSolarKW:-1},{demandKW:Infinity},{terrainSunFraction:-.1},{terrainSunFraction:.2,effectiveSunFraction:.3}])expect(()=>classify({...good,...bad})).toThrow();
});
