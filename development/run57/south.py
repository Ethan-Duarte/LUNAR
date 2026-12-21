"""Make the viewer-only, south-centered stereo cache from a verified display-v1 site."""
import numpy as np
import hashlib,json,zlib,sys
from pathlib import Path

def sha(b):return hashlib.sha256(b).hexdigest()
def read(w):
    z=np.frombuffer(w,'u1').reshape(-1,2,514,514).astype('i4')
    v=z[:,0]+256*z[:,1]
    return np.cumsum((v>>1)^-(v&1),axis=2,dtype=np.int16)[:,1:-1,1:-1]

def encode(x):
    d=x.astype('i4')
    d[:,1:]=np.diff(d,axis=1)
    z=(d<<1)^(d>>31)
    return z.astype('u1').tobytes()+(z>>8).astype('u1').tobytes()

def main(site,out):
    index=(site/'index.json').read_bytes()
    assert sha(index)=='21468fc000945ac0031b826bb3167987f49edd9f126ba7402e1135d13ae10965'
    meta=json.loads(index)
    out.mkdir(parents=True,exist_ok=True)
    side=3072
    pins=[]
    for ppd in (256,128,64,32):
        step=.120*256/ppd
        extent=side*step/2
        rings=[]
        for b in meta['bands']:
            if b['ppd']!=ppd or (90-b['bottom'])*2*30.32>extent*1.42+1:continue
            pages=[]
            for i in range((b['count']+3)//4):
                k=b['start']+i
                blob=zlib.decompress((site/f'{k}.bin').read_bytes())
                assert sha(blob)==meta['hashes'][k]
                pages.extend(read(blob))
            data=np.hstack(pages)[:,:int(360*ppd/b['stride'])]
            rings.append(((90-b['bottom'])*2*ppd,(90-b['top'])*2*ppd,data[::-1]))
        axis=step*(np.arange(side)+.5-side/2)
        result=[]
        for y in np.split(axis,48):
            row=np.degrees(2*np.arctan(np.hypot(axis,y[:,None])/3474.8))*ppd-.5
            lon=np.degrees(np.arctan2(y[:,None],axis))%360
            def sample(r):
                h=np.full(row.shape,np.nan)
                for a,b,data in rings:
                    mask=(a<=r)&(r<b)
                    if not mask.any():continue
                    x=lon[mask]*data.shape[1]/360-.5
                    u=np.floor(x).astype(int)
                    v=r[mask]-a
                    h[mask]=data[v,u]*(1-(x-u))+data[v,(u+1)%data.shape[1]]*(x-u)
                assert np.isfinite(h).all()
                return h
            i=np.floor(row).astype(int)
            result.append(np.rint(sample(i)*(1-(row-i))+sample(i+1)*(row-i)).astype('i2'))
        h=np.vstack(result)
        blob=encode(h)
        pin=sha(blob)
        compressed=zlib.compress(blob,5)
        (out/f'south-{ppd}.bin').write_bytes(compressed)
        pins.append(pin)
        print(ppd,step,pin,len(compressed),h.min(),h.max(),flush=True)
    (out/'pins.json').write_text(json.dumps(pins))
if __name__=='__main__':main(*map(Path,sys.argv[1:]))
