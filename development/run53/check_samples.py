"""Independent pixel spot checks, including horizontal gutters and polar band wraps."""
from pathlib import Path
import numpy as np
import json,zlib,sys

def check(root,source):
    d=root/"display-v1"
    m=json.loads((d/"index.json").read_bytes())
    raw=sorted(source.glob("LDEM_256_*.IMG"))
    assert len(raw)==4
    imgs=[np.memmap(p,'<i2','r',shape=(23040,46080)) for p in raw]
    ct=0
    for b in m['bands']:
        for i in [0,b['count']-1]:
            n=b['start']+i//4
            a=np.frombuffer(zlib.decompress((d/f'{n}.bin').read_bytes()),dtype='u1').reshape(-1,2,514,514)[i%4].astype('i4')
            z=a[0]+256*a[1]
            p=np.cumsum((z>>1)^-(z&1),axis=1).astype('<i2')
            ratio=256//b['ppd']
            sx=ratio*b['stride']
            for y in [0,min(511,(b['bottom']-b['top'])*512//ratio-1)]:
                for x in [-1,0,13,min(511,92160//sx-1-512*i),512]:
                    Y=b['top']*512+y*ratio
                    X=((512*i+x)*sx)%92160
                    data=imgs[2*(Y//23040)+X//46080]
                    mean=data[Y%23040:Y%23040+ratio,X%46080:X%46080+sx].mean()
                    assert int(np.rint(mean))==p[y+1,x+1]
                    ct+=1
    print(ct,"independent raw-pixel checks passed")

if __name__=="__main__":
    check(Path(sys.argv[1]),Path(sys.argv[2]))
