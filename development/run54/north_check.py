"""Independent sample and orientation checks against the native LDEM_256 pack."""
from pathlib import Path
import json,zlib,hashlib,sys
import numpy as np

def read(path,side):
    raw=zlib.decompress(path.read_bytes())
    planes=np.frombuffer(raw,'u1').reshape(2,side,side).astype('i4')
    flags=planes[0]+planes[1]*256
    dn=np.cumsum((flags>>1)^-(flags&1),axis=1).astype('<i2')
    return dn,hashlib.sha256(raw).hexdigest()

def audit(root,original=None):
    globe=root/'data/globe'
    meta=json.loads((globe/'north.json').read_bytes())
    full=None
    for factor in (1,2,4,8,16):
        desc=meta['levels'][str(256//factor)]
        n=3072//factor
        data,digest=read(globe/desc['name'],n)
        assert digest==desc['wire_sha256']
        if full is None:
            full=data
            if original:
                assert hashlib.sha256(original.read_bytes()).hexdigest()==meta['sha256']['img']
                source=np.memmap(original,'<i2','r',shape=(7624,7624))
                np.testing.assert_array_equal(source[2276:5348,2276:5348],full)
        else:
            mean=np.rint(full.reshape(n,factor,n,factor).mean(axis=(1,3)))
            np.testing.assert_array_equal(mean,data)
    print('All 5 polar levels verified.', 'Full crop matches PDS.' if original else 'PDS verification omitted.')
    # Use exact LDEM_256 sample centres every 5 degrees around the pole.
    # Also predict each height with the E and N axes transposed as a negative control.
    records=[]
    for lat in [84.35,84.8,85.11,86.25,87.5,88.67,89.25,89.78]:
        y=int((90-lat)*256)
        r=2*1737.4*np.tan(np.radians((y+.5)/256)/2)/.120
        for lon in range(0,360,5):
            x=lon*256
            theta=np.radians((x+.5)/256)
            k=180*(y//512)+x//512
            dn,_=read(root/'ldem256-v1'/'g'/f'{k}.bin',514)
            z=float(dn[y%512+1,x%512+1])*.5
            def sample(col,row):
                u=1535.5+col
                v=1535.5+row
                i,j=int(u),int(v)
                wx,wy=u-i,v-j
                return .5*np.array([1-wy,wy])@full[j:j+2,i:i+2]@np.array([1-wx,wx])
            a,b=r*np.sin(theta),r*np.cos(theta)
            records.append((z,sample(a,b),sample(b,a)))
    base,new,wrong=np.array(records).T
    error=np.abs(base-new)
    print('n =',len(base),'median and p95 absolute difference (m)',np.percentile(error,[50,95]))
    print('height correlation',np.corrcoef(base,new)[0,1], 'transposed median absolute difference (m)',np.median(abs(base-wrong)))
    assert np.median(error)<25 and np.median(error)*10<np.median(abs(base-wrong))
if __name__=="__main__":
    audit(Path(sys.argv[1]),Path(sys.argv[2]) if len(sys.argv)>2 else None)
