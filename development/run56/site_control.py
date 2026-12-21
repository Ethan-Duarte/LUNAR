"""Extract the original 2 m posts around Eagle and check registration of mission maps.
Usage: python site_control.py APOLLO_11.ZIP NAC_DTM_APOLLO11.TIF NAC_DTM_APOLLO11.LBL OUTPUT_DIR
Run from the source tree. All ambient paths come from inputs or this repository.
"""
import hashlib, json, math, sys
from pathlib import Path
import numpy as np
from PIL import Image
from apollo import audit,radius

base='https://pds.lroc.im-ldi.com/data/LRO-L-LROC-5-RDR-V1.0/LROLRC_2001/DATA/SDP/NAC_DTM/APOLLO11/NAC_DTM_APOLLO11.'
pins={'LBL':'f86d7d5c670cb2ff8ce02e04901dac340d92358306f79b539ecd2b20f11f515b',
      'TIF':'920da622e3d7c3f047c67a970b5429aaadf00f886804e3fc6c72f6e5298043e9'}

def arc(lat,lon,p):
    a,b=map(math.radians,(lat,p['lat_N']))
    d=math.radians(p['lon_E']-lon)
    v=math.sin((a-b)/2)**2+math.cos(a)*math.cos(b)*math.sin(d/2)**2
    return 2*radius*math.asin(math.sqrt(v))

def run(archive,dtm,label,out):
    out.mkdir(parents=True,exist_ok=True)
    records=audit(archive)
    for file,ext in [(dtm,'TIF'),(label,'LBL')]:
        if hashlib.sha256(file.read_bytes()).hexdigest()!=pins[ext]:raise ValueError('Different data release')
    photo=Image.open(dtm)
    if photo.size!=(2111,13978) or photo.mode!='F':raise ValueError('Unexpected image')
    sx,sy,_=photo.tag_v2[33550]
    _,_,_,west,north,_=photo.tag_v2[33922]
    # GDAL tie point at the outer corner of the first area pixel. Confirm
    # independently against the PDS label's fractional offsets.
    assert np.allclose([sx,sy,west,north],[2,2,-2*(2374376.5+.5),2*(18747.5+.5)],atol=.00001,rtol=0)
    assert photo.tag_v2[34735][8:12]==(1025,0,1,1)
    lm=next(p for p in records['equipment'] if p['Equipment']=='LM descent stage')
    lrrr=next(p for p in records['equipment'] if p['Equipment']=='LRRR')
    model=json.loads((Path(__file__).resolve().parents[2]/'frontend/public/data/missions.json').read_text())
    site=next(p for p in model if p['id']=='apollo-11')
    x0=int((lm['x_m']-west)/sx)-256
    y0=int((north-lm['y_m'])/sy)-256
    grid=np.asarray(photo.crop((x0,y0,x0+512,y0+512)),dtype='<f4')
    assert grid.shape==(512,512) and np.all(np.isfinite(grid)) and np.all(np.abs(grid)<12000)
    corner=[west+x0*sx,north-y0*sy]
    def sample(x,y):
        i=(x-corner[0])/sx-.5
        j=(corner[1]-y)/sy-.5
        col,row=math.floor(i),math.floor(j)
        if not (0<=row<511 and 0<=col<511):raise ValueError('Outside crop')
        a,b=i-col,j-row
        q=grid[row:row+2,col:col+2].astype(float)
        return float(np.array([1-b,b])@q@np.array([1-a,a]))
    for p in records['equipment']+records['camera_groups']:
        p['height_sample_m']=sample(p['x_m'],p['y_m'])
        p['eagle_distance_m']=arc(lm['lat_N'],lm['lon_E'],p)
    points=[]
    for frame in ['5954-5961','5962']:
        p=next(p for p in records['camera_groups'] if p['ID']==frame)
        dx=lm['x_m']-p['x_m']
        dy=lm['y_m']-p['y_m']
        line=[sample(p['x_m']+dx*t,p['y_m']+dy*t) for t in np.linspace(0,1,31)]
        points.append({'group':frame,'distance_m':p['eagle_distance_m'],
                       'map_bearing_toward_LM_deg':math.degrees(math.atan2(dx,dy))%360,
                       'ground_profile_to_LM_m':line,'crop_start_minus_LM_m':line[0]-line[-1]})
    crop=out/'apollo11-posts.f32'
    crop.write_bytes(grid.tobytes())
    metadata={'source':{ext:base+ext for ext in pins},'sha256':pins,
              'product':'NAC_DTM_APOLLO11 v1.9', 'mapping':records['url'],'archive_sha256':records['sha256'],
              'layout':'512 x 512, row-major little-endian float32 metres, north first, sample centres offset by half a pixel',
              'projection':records['projection'],'northwest_outer_corner_m':corner,'dx_dy_m':[sx,-sy],
              'crop_sha256':hashlib.sha256(crop.read_bytes()).hexdigest(),
              'hardware_count':len(records['equipment']),'camera_group_count':len(records['camera_groups']),
              'catalog_vs_map_m':{'LM':arc(site['lat'],site['lon'],lm),'LRRR':arc(.67345,23.47307,lrrr)},
              'sightlines':points,'warning':'Group locations and terrain samples only. No optical axis, model attitude, camera height or ground-plane fit.'}
    for file,record in [('apollo11-control',metadata),('apollo11-points',records)]:
        (out/(file+'.json')).write_text(json.dumps(record,indent=2)+'\n')
    print(metadata['catalog_vs_map_m'])
    for r in points:print(r['group'],r['distance_m'],r['map_bearing_toward_LM_deg'],r['crop_start_minus_LM_m'])

if __name__=='__main__':run(*map(Path,sys.argv[1:]))
