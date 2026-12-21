"""Cross-check an exported 64 ppd horizon directly against the uncompressed PDS IMG.
Uses a full non-culled NumPy sweep. Restricted to nonpolar paths for this test.
"""
import hashlib
import json
import sys
from pathlib import Path
import numpy as np

def check(file, export):
    saved = json.loads(Path(export).read_text(encoding='utf-8'))['grid']
    assert saved['product']=='LDEM_64' and saved['azStepDeg']==0.5 and saved['maxRangeKm']==300
    assert abs(saved['lat'])<79 and saved['polarCapSamples']==0
    with open(file,'rb') as f:
        digest=hashlib.file_digest(f,'sha256').hexdigest()
    receipt=json.loads(Path(__file__).with_name('receipt.json').read_bytes())['products'][0]
    assert digest == receipt['image_sha256']
    raster=np.memmap(file,dtype='<i2',mode='r',shape=(11520,23040))
    def height(a,b):
        x=(np.rad2deg(b)%360)*64-.5
        y=(90-np.rad2deg(a))*64-.5
        i=np.floor(x).astype(int)
        j=np.floor(y).astype(int)
        dx=x-i
        dy=y-j
        return .5*sum(raster[j+r,(i+c)%23040]*(dx if c else 1-dx)*(dy if r else 1-dy)
                     for r in (0,1) for c in (0,1))
    radius=1737400.
    a,b=np.deg2rad([saved['lat'],saved['lon']])
    ground=height(a,b)
    distances=[]
    d=20.
    while d<=300000:
        distances.append(d)
        d+=max(20.,d/500)
    s=np.array(distances)/radius
    angles,ranges=[],[]
    for start in range(0,720,36):
        az=np.deg2rad(.5*np.arange(start,start+36)[:,None])
        lat=np.arcsin(np.sin(a)*np.cos(s)+np.cos(a)*np.sin(s)*np.cos(az))
        lon=b+np.arctan2(np.sin(az)*np.sin(s)*np.cos(a),np.cos(s)-np.sin(a)*np.sin(lat))
        r=radius+height(lat,lon)
        el=np.arctan2(r*np.cos(s)-(radius+ground+saved['observerHeightM']),r*np.sin(s))
        angles.extend(np.rad2deg(el.max(axis=1)))
        ranges.extend(np.array(distances)[el.argmax(axis=1)]/1000.)
    result=dict(latitude=saved['lat'],east_longitude=saved['lon'],mast_m=saved['observerHeightM'],
        source_sha256=digest,grid=saved['source']['product'],ground_m=float(ground),bearings=len(angles),
        samples=len(distances)*len(angles),browser_skipped=saved['source']['culled'],
        max_elevation_difference_deg=float(np.max(np.abs(np.subtract(angles,saved['elevDeg'])))),
        max_range_difference_m=float(np.max(np.abs(np.subtract(ranges,saved['distKm'])))*1000))
    print(json.dumps(result,indent=2))
    assert abs(ground-saved['hM'])<1e-6
    assert result['max_elevation_difference_deg']<1e-7 and result['max_range_difference_m']<1e-4

if __name__=='__main__': check(*sys.argv[1:])
