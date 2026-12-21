"""A display diagnostic for paired, axis-centered, slope-mode screenshots.
Use the 932 x 650 view with analysis hidden and the time and pose in README.
"""
import sys,json
import numpy as np
from PIL import Image

def evaluate(path):
    a=np.array(Image.open(path),float)
    assert a.shape[:2]==(650,932)
    # WebGL canvas x=0..931, y=52..591, both end points inclusive.
    y,x=np.mgrid[:650,:932]
    x=x-465.5
    y=y-321.5
    r=np.hypot(x,y)
    gy,gx=np.gradient(a[:,:,0]-a[:,:,1])
    tangential=(gy*x-gx*y)/r
    radial=(gx*x+gy*y)/r
    result=[]
    for lo,hi in [(3,25),(5,50),(10,90),(50,125)]:
        mask=(r>lo)&(r<hi)
        t,d=(float(np.sqrt(np.mean(k[mask]**2))) for k in (tangential,radial))
        result.append(dict(annulus_px=[lo,hi],pixels=int(mask.sum()),tangent_rms=t,radial_rms=d,ratio=t/d))
    return result

if __name__=="__main__":
    print(json.dumps({f'input{i}':evaluate(s) for i,s in enumerate(sys.argv[1:])},indent=2))
