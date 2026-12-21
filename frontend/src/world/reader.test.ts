import {afterEach,describe,expect,it,vi} from 'vitest'
import {service,region,decodeRows,sample,side,World} from './reader'
import {trace} from './trace'
const page=new URL('https://example.org/LUNAR/?lat=12')
afterEach(()=>vi.unstubAllGlobals())
describe('public LDEM_256',()=>{
  it('keeps the site path and excludes coordinates, cookies and arbitrary overrides',()=>{
    expect(service('self',page)).toBe('https://example.org/LUNAR/ldem256-v1/')
    expect(service('https://data.example.org',page)).toBe('https://data.example.org/ldem256-v1/')
    for(const u of ['http://example.org','https://k@data.test','https://data.test?key=hi','/foo','',undefined]){
      expect(service(u,page)).toBe('')
    }
    for(const q of ['0','1'])expect(service('self',new URL('?lola='+q,page))).toBe('')
    expect(service('self',page,true)).toBe('')
    expect(service('self',new URL('file:///viewer.html'))).toBe('')
  })
  it('restarts row prediction and restores modular signed readings',()=>{
    expect([...decodeRows(new Uint8Array([255,1,254,2,255,0,255,0]),2)]).toEqual([-32768,32767,32767,-32768])
    expect(()=>decodeRows(new Uint8Array(1))).toThrow('length')
  })
  it('wraps longitudes and registers northern and southern edge means',()=>{
    expect(region(0,-180)).toBe(region(0,180))
    expect(region(-90,360)).toBe(89*180)
    expect(region(15,180)).toBe(6750)
    const d=new Int16Array(side**2).fill(24)
    expect(sample(d,0,[20,-10],90,0)).toBe(10)
    expect(sample(d,0,[20,-10],90-1/1024,0)).toBe(11)
    expect(sample(d,89*180,[20,-10],-90,360)).toBe(-5)
    d[1*side+1]=-8
    expect(sample(d,0,[20,-10],90-1/512,1/512)).toBe(-4)
  })
  it('rejects unavailable, truncated and corrupt responses before reading a block',async()=>{
    const w=new World('https://data.test/')
    const f=vi.fn().mockResolvedValueOnce(new Response('',{status:404}))
      .mockResolvedValueOnce(new Response('404.html')).mockResolvedValueOnce(new Response(new Uint8Array(539152)))
    vi.stubGlobal('fetch',f)
    await expect(w.open()).rejects.toThrow('404')
    await expect(w.open()).rejects.toThrow('Incomplete')
    await expect(w.open()).rejects.toThrow('integrity')
    await expect(w.block(0)).rejects.toThrow('Invalid')
    expect(f).toHaveBeenCalledWith('https://data.test/index.bin',expect.objectContaining({credentials:'omit',referrerPolicy:'no-referrer'}))
  })
  it('rejects invalid coordinates, out of range instruments and cancelled work without a request',async()=>{
    const f=vi.fn(),w=new World('https://data.test/')
    vi.stubGlobal('fetch',f)
    await expect(trace(w,91,0,0)).rejects.toThrow('Invalid')
    await expect(trace(w,0,0,-1)).rejects.toThrow('Invalid')
    await expect(trace(w,0,NaN,0)).rejects.toThrow('Invalid')
    await expect(w.open(AbortSignal.abort())).rejects.toThrow('Cancelled')
    expect(f).not.toHaveBeenCalled()
  })
})
