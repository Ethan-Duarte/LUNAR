"""Compare corresponding decoded samples in the 32-pixel overlaps."""
from pathlib import Path
import sys,json
from PIL import Image
import numpy as np
root=Path(sys.argv[1])
top,bottom,left,right=({} for i in range(4))
for k in range(1200):
    with Image.open(root/f'{k}.webp') as img:
        y,x=divmod(k,60)
        m=np.array(img.convert('L'))
        for d,s in [(top,m[:32,:]),(bottom,m[-32:,:]),(left,m[:,:32]),(right,m[:,-32:])]:
            d[k]=s.copy()
def residual(x,y):
    return float(np.abs(x.astype('i2')-y).mean())
def stats(v):
    return dict(pairs=len(v),mean_DN=float(np.mean(v)),worst_pair_mean_DN=max(v))
h=[residual(right[i],left[i-i%60+(i+1)%60]) for i in range(1200)]
v=[residual(bottom[i],top[i+60]) for i in range(1140)]
print(json.dumps(dict(horizontal=stats(h),vertical=stats(v),zero_meridian=stats(h[59::60]),equator=stats(v[540:600])),indent=2))
assert max(v+h)<4
