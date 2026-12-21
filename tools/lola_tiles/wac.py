"""Pack the pinned LROC 643 nm WAC_EMP browse GeoTIFFs into display tiles."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import numpy as np
from PIL import Image

HERE = Path(__file__).parent
PREFIX = 'WAC_EMP_643NM_'
H,W = 18240,27360
SIDE, PAD = 1824,16

def digest(p):
    with p.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()

def prepare(root):
    pins = json.loads((HERE/'wac_sources.json').read_bytes())
    result = []
    for name, info in pins.items():
        f = root/(name+'.TIF')
        if not f.exists():
            f = root/(name[len(PREFIX):-len('_304P')]+'.tif')
        if f.stat().st_size != 147337+W*H or digest(f)!=info['sha256']:
            raise ValueError(f'Unrecognized image {name}')
        # The pinned 8-bit TIFFs have contiguous, uncompressed north-first rows.
        result.append(np.memmap(f,'u1','r',offset=147337,shape=(H,W)))
    return result

def cut(maps,key):
    j,i = divmod(key,60)
    y = np.clip(np.arange(-PAD,SIDE+PAD)+SIDE*j,0,2*H-1)
    x = (np.arange(-PAD,SIDE+PAD)+SIDE*i)%(4*W)
    data = np.empty((len(y),len(x)),'u1')
    for row in np.unique(y//H):
        use_y = y//H==row
        for col in np.unique(x//W):
            use_x = x//W==col
            data[np.ix_(use_y,use_x)] = maps[4*row+col][np.ix_(y[use_y]%H,x[use_x]%W)]
    return data

def build(root,out,jobs):
    maps = prepare(root)
    out.mkdir(exist_ok=True,parents=True)
    def write(key):
        dn = cut(maps,key)
        photo = Image.fromarray(dn)
        if dn.min()==0:
            photo.putalpha(Image.fromarray((dn!=0).astype('u1')*255))
            photo = photo.convert('RGBA')
        target = out/f'{key}.webp'
        photo.save(target,quality=81,method=3)
        if key%60==0:
            print(f'Band {1+key//60}/20',flush=True)
        return [target.stat().st_size,digest(target)]
    with ThreadPoolExecutor(jobs) as pool:
        tiles = list(pool.map(write,range(1200)))
    index = out/'index.json'
    index.write_bytes((json.dumps(dict(product='WAC_EMP_643NM_304P',ppd=304,side=SIDE,pad=PAD,
        north=60,west=0,cols=60,rows=20,tiles=tiles),separators=(',',':'))+'\n').encode())
    print('Display index',index.stat().st_size,digest(index),'bytes of tiles',sum(t[0] for t in tiles))

if __name__=='__main__':
    a=argparse.ArgumentParser(description=__doc__)
    a.add_argument('source',type=Path)
    a.add_argument('out',type=Path)
    a.add_argument('--jobs',type=int,default=3,choices=range(1,9))
    opt=a.parse_args()
    build(opt.source,opt.out,opt.jobs)
