"""Near-field matched-input comparison of production and independent tracers.

Uses cropped production terrain and exact exported distance samples. Agreement
is code-level numerical evidence, not an independent measurement of lunar truth.
"""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np
try:
    from tools.polar_horizon_diagnostic import PolarRaster, trace
except ModuleNotFoundError:
    from polar_horizon_diagnostic import PolarRaster, trace

ANGLE_TOL_DEG=2e-6
RANGE_TOL_KM=1e-6
GROUND_TOL_M=1e-6


def compare(payload):
    if payload['radiusM']!=1737400 or payload['azStepDeg']!=.5:
        raise ValueError('Unexpected declared radius or bearing grid')
    distance=np.asarray(payload['distancesM'],dtype=float)
    if not np.array_equal(distance,np.arange(20,10001,20)):
        raise ValueError('Matched near-field contract requires exact20 m samples through10 km')
    rows=[]
    if sorted(r['index'] for r in payload['rows'])!=[10,147]:
        raise ValueError('Both fixed outliers are required')
    for row in payload['rows']:
        tile=row['tile'];n=tile['size']
        raw=np.asarray(tile['heightM'],dtype=float).reshape(n,n)
        if row['observerHeightM']!=2 or tile['pixelM']!=80 or not np.isfinite(raw).all():
            raise ValueError('Expected finite80 m production terrain and2 m observer')
        sampler=PolarRaster(raw,pixel_m=tile['pixelM'],scale_m=1.,centre_xy_m=tile['centreXYM'])
        result=trace(sampler.sample,row['lat'],row['lon'],height_m=2,az_step_deg=.5,
                     max_range_m=10000,range_step_m=20,distances_m=distance)
        angles=np.asarray(result['horizonDeg'])-row['horizonDeg']
        ranges=np.asarray(result['distanceKm'])-row['distanceKm']
        ground=result['groundM']-row['groundM']
        maximum=float(np.max(np.abs(angles)));maximum_range=float(np.max(np.abs(ranges)))
        passed=maximum<=ANGLE_TOL_DEG and maximum_range<=RANGE_TOL_KM and abs(ground)<=GROUND_TOL_M
        rows.append({'index':row['index'],'status':'PASS' if passed else 'FAIL',
                     'groundDifferenceM':ground,'horizonRmsDeg':float(np.sqrt(np.mean(angles*angles))),
                     'horizonMaxAbsDeg':maximum,'limitingRangeMaxAbsKm':maximum_range,
                     'independent':result})
    return {'kind':'Same terrain and ray grid; near-field implementation comparison only',
            'status':'PASS' if all(r['status']=='PASS' for r in rows) else 'FAIL',
            'limits':{'horizonMaxAbsDeg':ANGLE_TOL_DEG,'limitingRangeMaxAbsKm':RANGE_TOL_KM,'groundAbsM':GROUND_TOL_M},
            'sourcePngSha256':payload['sourcePngSha256'],'rows':rows,
            'scope':'Two fixed outliers;720 bearings;500 distance samples to10 km. Does not test full300 km, primary raster registration, ephemerides or mission suitability.'}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--input',type=Path,required=True);p.add_argument('--out',type=Path,required=True)
    a=p.parse_args();raw=a.input.read_bytes();result=compare(json.loads(raw))
    result['inputSha256']=hashlib.sha256(raw).hexdigest()
    a.out.write_text(json.dumps(result,indent=2,allow_nan=False)+'\n')
    print(json.dumps([{k:v for k,v in r.items() if k!='independent'} for r in result['rows']],indent=2))
    raise SystemExit(0 if result['status']=='PASS' else 2)

if __name__=='__main__':main()
