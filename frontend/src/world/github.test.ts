import {readFile} from 'node:fs/promises'
import {afterEach, expect, it, vi} from 'vitest'
import {fullViewer} from '../ui/edition'
import {validateProfile} from '../ui/gridProfile'

afterEach(() => {vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetModules()})

it('only points visitors to an explicitly configured, separate HTTPS site', () => {
 const here='https://ethan-duarte.github.io'
 expect(fullViewer(' https://full.example.org/ ',here)).toBe('https://full.example.org')
 for(const v of [undefined,'',here,'javascript:void(0)','http://viewer.test','https://a@b.example','https://viewer.test/?foo','https://viewer.test/page']){
  expect(fullViewer(v,here)).toBe('')
 }
})

it('prevents saved profiles crossing between native releases',()=>{
 const p={product:'LDEM_64',lat:15,lon:180,observerHeightM:2,radiusM:1737400,hM:2370.375,azStepDeg:0.5,
  elevDeg:Array(720).fill(0),distKm:Array(720).fill(1),maxRangeKm:300,polarCapSamples:0,source:{verification:'fixture'}}
 expect(validateProfile(p,15,180,2,'LDEM_64')).toBe(p)
 expect(()=>validateProfile(p,15,180,2)).toThrow()
 expect(()=>validateProfile({...p,product:'LDEM_256'},15,180,2,'LDEM_64')).toThrow()
})

it('reads the checked-in 64 px/degree data at the seam, tile boundaries and both caps', async()=>{
 vi.stubEnv('MODE','github')
 vi.resetModules()
 vi.stubGlobal('fetch',async(url:string)=>new Response(new Uint8Array(await readFile('../pages-data'+new URL(url).pathname))))
 const {World,region,service,sample,nativeCount,verify}=await import('./reader')
 const {Display,displayMetres}=await import('../scene/displayReader')
 const url=service('self',new URL('https://site.example/'))
 expect(url).toBe('https://site.example/ldem64-v1/')
 expect(nativeCount).toBe(1035)
 const w=new World(url)
 await w.open()
 // Means of the four adjacent pixels in the original row-major PDS raster, in metres.
 for(const [a,b,h] of [[15,180,2370.375],[0,0,-717.75],[0,360,-717.75],[-89,12,-1019.5],[82,8,-680.25],[-86,304,-3266.875],
   [90,57,w.poles[0]/2],[-90,322,w.poles[1]/2]]){
  const k=region(a,b)
  expect(sample(await w.block(k),k,w.poles,a,b)).toBeCloseTo(h,8)
 }
 const display=new Display(url,false)
 const s=await display.read({eye:[1795.4,0,0],forward:[-1,0,0],right:[0,1,0],up:[0,0,1],tx:.5,ty:.364,width:980,height:720,
  quality:'high',cache:false},new AbortController().signal)
 expect(s.ppd).toBe(64)
 expect(displayMetres(s,0,0)).toBeCloseTo(-717.75,8)
 await expect(verify(new ArrayBuffer(8),'0'.repeat(64))).rejects.toThrow('integrity')
},30000)
