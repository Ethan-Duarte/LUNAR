"""Register Apollo 11 frames without moving the lander or changing terrain.
Usage from source root: python development/run57/register.py DTM.TIF CONF.TIF M150361817_50CM.TIF
"""
from pathlib import Path
import hashlib,json,sys
import numpy as np
from PIL import Image
from scipy.interpolate import RegularGridInterpolator
from scipy.optimize import least_squares
from scipy.ndimage import map_coordinates
d=Path(__file__).resolve().parent
pub=d.parents[1]/'frontend/public/data/apollo11'
cams=json.loads((d/'controls.json').read_bytes())
def digest(file):
 with open(file,'rb') as stream:
  h=hashlib.sha256()
  for chunk in iter(lambda:stream.read(1<<20),b''):h.update(chunk)
 return h.hexdigest()
paths=list(map(Path,sys.argv[1:]))
assert [digest(p) for p in paths]==cams['sha256']
Image.MAX_IMAGE_PIXELS=500_000_000
lm=cams['LM descent stage']
R=1737400.
x0,y0,h0=lm['x_m'],lm['y_m'],lm['height_sample_m']
eastScale=np.cos(np.radians(lm['lat_N']))/np.cos(np.radians(1))
def xy(pt):
 return np.array([(pt['x_m']-x0)*eastScale,pt['y_m']-y0])
def coords(t,e,n):
 x,y=t.tag_v2[33922][3:5]
 step=t.tag_v2[33550][0]
 return (y-y0-n)/step-.5,(x0-x+e/eastScale)/step-.5
def axis(a):
 return np.r_[np.arange(0,180,2),np.arange(180,600,6),np.arange(600,a+1,12)]
X=np.r_[-axis(2800)[:0:-1],axis(960)]
N=np.r_[-axis(2256)[:0:-1],axis(2256)]
E,Y=np.meshgrid(X,N)
with Image.open(paths[0]) as t:
 H=map_coordinates(np.asarray(t),coords(t,E,Y),order=1).astype(float)
assert H.min()>-2200 and H.max()<-1600
H-=h0+(E*E+Y*Y)/(2*R)
# Draw the source orthoimage at the nearest supported texture resolution in
# the inner 360 m. Keep a second texture for the outer grid.
with Image.open(paths[2]) as t:
 assert t.mode=='L'
 for name,xx,nn in [('near',np.arange(-179.75,180,.5),np.arange(179.75,-180,-.5)),('far',np.arange(-2800,960,2),np.arange(2256,-2256,-2))]:
  a,b=coords(t,*np.meshgrid(xx,nn))
  # nearest measured pixels, no contrast edits
  arr=np.asarray(t)[a.round().astype(int),b.round().astype(int)]
  arr.tofile(pub/(name+'.u8'))
with Image.open(paths[1]) as t:
 conf=np.asarray(t)
 def code(pt):
  return int(conf[tuple(round(i) for i in coords(t,*xy(pt)))])
H.astype('<f4').tofile(pub/'terrain.f32')
ground=RegularGridInterpolator((N,X),H)
def point(e,n):
 return np.array([float(e),float(ground([[n,e]])[0]),float(-n)])
scene=dict(latitude=lm['lat_N'],longitude=lm['lon_E'],height=h0,east=X.tolist(),north=N.tolist(),frames={},
 marks={k:point(*xy(cams[k])).tolist() for k in ['Flag','SWC','LRRR']})
report=dict(confidence={k:code(cams[k]) for k in ['LM descent stage','5954-5961','5962','Flag','SWC','LRRR']})
f=742*6.11  # pixels per 10 mm from the reseau, nominal focal length in units of 10 mm
for num,station,xc,left,right in [('5961','5954-5961',1380,1010,1990),('5962','5962',1960,1370,2800)]:
 photo=pub/(num+'-lpi.jpg')
 assert digest(photo)==cams['scans'][num]
 img=np.asarray(Image.open(photo).convert('L'))
 # Leave out the central region with LM, flag and SWC. No curve warping.
 cols=np.arange(110,3800,54)
 cols=cols[(cols<left)|(cols>right)]
 rows=np.array([np.argmax(np.median(img[:2200,x-8:x+9],axis=1)>110) for x in cols])
 assert rows.min()>900 and rows.max()<2100
 east,north=xy(cams[station])
 base=point(east,north)
 az=np.arctan2(-east,-north)
 # The profile includes relief inside the mapped area only.
 bearings=az+np.linspace(-.68,.68,1501)
 r=np.r_[np.arange(1,200,1),np.arange(200,2600,4)][None,:]
 e=east+np.sin(bearings[:,None])*r
 n=north+np.cos(bearings[:,None])*r
 elev=ground((n,e))
 def solve(height):
  eye=base+[0,height,0]
  rays=np.max((elev-eye[1])/r,axis=1)
  ridge=np.c_[np.sin(bearings),rays,-np.cos(bearings)]
  def project(v,angles):
   yaw,pitch,roll=angles
   fw=np.array([np.sin(yaw)*np.cos(pitch),np.sin(pitch),-np.cos(yaw)*np.cos(pitch)])
   right=np.array([np.cos(yaw),0,np.sin(yaw)])
   up=np.cross(right,fw)
   a,b=right*np.cos(roll)+up*np.sin(roll),up*np.cos(roll)-right*np.sin(roll)
   return 1950+f*(v@a)/(v@fw),1950-f*(v@b)/(v@fw)
  def residual(angles):
   a,b=project(ridge,angles)
   return np.interp(cols,a,b)-rows
  def err(angles):
   return np.r_[residual(angles)[::2],(project(-eye,angles)[0]-xc)*6]
  fit=least_squares(err,[az+(1950-xc)/f,(np.mean(rows)-1950)/f,.05],loss='soft_l1',f_scale=14)
  angles=fit.x
  def proj(pt):
   return list(map(float,project(np.asarray(pt)-eye,angles)))
  def rms(x):return float(np.sqrt(np.mean(x*x)))
  dif=residual(angles)
  return dict(eye=eye.tolist(),angles=np.degrees(angles).tolist(),focal=f,holdout=rms(dif[1::2])),dict(
   height=height,trainRms=rms(dif[::2]),holdoutRms=rms(dif[1::2]),minMax=[float(dif.min()),float(dif.max())],
   foot=proj([0,0,0]),flag=proj(scene['marks']['Flag']),swc=proj(scene['marks']['SWC']),
   test=[[int(x),int(y),round(float(delta),2)] for x,y,delta in zip(cols[1::2],rows[1::2],dif[1::2])])
 frame,stats=solve(1.4)
 scene['frames'][num]=frame
 stats['station']=station
 stats['heightSensitivity']=[solve(h)[0] for h in [1.2,1.6]]
 report[num]=stats
 print(num,frame,{k:v for k,v in stats.items() if k not in ('test','heightSensitivity')})
print(report['confidence'])
(d/'fit.json').write_text(json.dumps(report,indent=2)+'\n')
(pub/'site.json').write_text(json.dumps(scene,separators=(',',':'))+'\n')
