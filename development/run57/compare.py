"""Orientation and seam checks on the actual display products in the release."""
from pathlib import Path
import numpy as np
from PIL import Image
import json,hashlib,zlib
from scipy.ndimage import map_coordinates
root=Path(__file__).resolve().parents[2]/'frontend/public/data'
a=np.asarray(Image.open(root/'terrain/sp_dem_L1.png'))
survey=(256*a[:,:,0].astype(float)+a[:,:,1])*.5-10000
pins=(root.parents[1]/'src/scene/south.ts').read_text().split('const pins=')[1].splitlines()[0]
result={}
theta=np.arange(0,360,.33)*np.pi/180
def read(j):
 b=zlib.decompress((root/f'globe/south-{256>>j}.bin').read_bytes())
 assert hashlib.sha256(b).hexdigest()==json.loads(pins)[j]
 rows=np.frombuffer(b,np.uint8).reshape(2,3072,3072)
 v=rows[0].astype('i4')+(rows[1].astype('i4')<<8)
 return .5*np.cumsum((v>>1)^-(v&1),axis=1,dtype='i4')
def test(a,b):
 d=np.abs(a-b)
 r=float(np.corrcoef(a.ravel(),b.ravel())[0,1])
 assert r>.95
 return dict(n=d.size,medianAbs_m=float(np.median(d)),p95Abs_m=float(np.percentile(d,95)),correlation=r)
prev=None
for j in range(4):
 a=read(j)
 r=(np.linspace(135000,163000,30) if not j else 184320*2**(j-1)*np.linspace(.90,.98,30))[:,None]
 x,y=r*np.cos(theta),r*np.sin(theta)
 def sample(h,k):return map_coordinates(h,[1535.5+y/k,1535.5+x/k],order=1)
 reference=map_coordinates(survey,[2047.5-x/80,2047.5+y/80],order=1) if not j else sample(prev,120*2**(j-1))
 result[str(120*2**j)]=test(sample(a,120*2**j),reference)
 prev=a
print(json.dumps(result,indent=2))
