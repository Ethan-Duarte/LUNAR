import type {EngineeringSettings,evaluateDesign} from './engineering'
export function readiness(result:ReturnType<typeof evaluateDesign>,settings:EngineeringSettings){
 const n=result.power.unmetKW.length
 const solar=result.generation.map(v=>v>1e-9),supplied=result.power.unmetKW.map(v=>v<=1e-6),storage=Array.from({length:n},(_,i)=>result.power.socKWh[i+1]>=settings.batteryKWh*settings.reserveSoc-1e-8),contact=result.contact.slice()
 const joint=Array.from({length:n},(_,i)=>supplied[i]&&storage[i]&&result.electricalConnected&&(!settings.requireEarth||contact[i])&&(!settings.requireDsn||!!result.dsnContact?.[i]))
 return {solar,supplied,storage,contact,joint,share:n?joint.filter(Boolean).length/n:0}
}
