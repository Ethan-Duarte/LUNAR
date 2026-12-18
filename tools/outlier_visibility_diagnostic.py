"""Diagnostic any-disc counter for stored skylines; never an acceptance replacement.

Small-angle disc strips approximate azimuth/elevation geometry. This independent
counter samples the upper disc edge densely (including its centre and limbs).
It is tested analytically, not certified against external lunar event timings.
"""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np

EPHEM_SHA256='912daf0dca875cd0859209aeb897fa2f1b07a2af5886bc1480d8778c839839e0'


def any_disc(horizon, azimuth, elevation, radius, columns=121):
    if columns < 3 or columns % 2 == 0:
        raise ValueError('Odd disc sampling count >=3 required')
    h=np.asarray(horizon,dtype=float)
    az,el,r=np.broadcast_arrays(np.asarray(azimuth,dtype=float),np.asarray(elevation,dtype=float),np.asarray(radius,dtype=float))
    if h.ndim!=1 or len(h)<2 or not all(np.isfinite(v).all() for v in [h,az,el,r]) or np.any(r<=0):
        raise ValueError('Invalid horizon/disc values')
    visible=np.zeros(az.shape,dtype=bool)
    scale=1/np.maximum(1e-6,np.cos(np.radians(el)))
    for ratio in np.linspace(-1,1,columns):
        pos=((az+ratio*r*scale)%360)/(360/len(h))
        left=np.floor(pos).astype(int);f=pos-left
        skyline=h[left%len(h)]*(1-f)+h[(left+1)%len(h)]*f
        top=el+r*np.sqrt(max(0.,1-ratio*ratio))
        visible |= top-skyline>1e-12
    return visible


def fraction(ephem, site, horizon, ground_m, columns=121, earth_radius_km=6371.):
    if not np.isfinite(earth_radius_km) or earth_radius_km <= 0:
        raise ValueError('Explicit finite positive Earth radius required')
    lat,lon=np.radians([site['lat'],site['lon']])
    u=np.array([np.cos(lat)*np.cos(lon),np.cos(lat)*np.sin(lon),np.sin(lat)])
    east=np.array([-np.sin(lon),np.cos(lon),0]);north=np.cross(u,east)
    direction=ephem[:,4:7].astype(float)
    centre=direction*(ephem[:,7].astype(float)/np.linalg.norm(direction,axis=1))[:,None]
    relative=centre-u*(1737.4+(ground_m+2)/1000)
    distance=np.linalg.norm(relative,axis=1)
    elevation=np.degrees(np.arcsin(np.clip((relative@u)/distance,-1,1)))
    azimuth=np.degrees(np.arctan2(relative@east,relative@north))%360
    radius=np.degrees(np.arcsin(earth_radius_km/distance))
    return float(np.mean(any_disc(horizon,azimuth,elevation,radius,columns)))


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--horizons',type=Path,required=True)
    p.add_argument('--ephemeris',type=Path,required=True)
    p.add_argument('--out',type=Path,required=True)
    p.add_argument('--earth-radius-km',type=float,default=6371.,
                   help='Spherical disc radius;6371 reproduces Run04,6378.137 matches current browser')
    a=p.parse_args();raw=a.ephemeris.read_bytes()
    if hashlib.sha256(raw).hexdigest()!=EPHEM_SHA256:raise ValueError('Not the fixed archived ephemeris')
    data=np.frombuffer(raw,dtype='<f4').reshape(-1,8)
    payload=json.loads(a.horizons.read_text());rows=[]
    for site in payload['rows']:
        if any(site[key]['observerHeightM'] != 2 for key in ['production', 'diagnostic']):
            raise ValueError('This fixed diagnostic requires a 2 m observer in both profiles')
        result={'index':site['index']}
        for label in ['production','diagnostic']:
            h=site[label]
            f=fraction(data,site,h['horizonDeg'],h['groundM'],121,a.earth_radius_km)
            fine=fraction(data,site,h['horizonDeg'],h['groundM'],241,a.earth_radius_km)
            result[label]={'any_disc_fraction_121':f,'any_disc_fraction_241':fine,
                           'disc_sampling_difference_pp':(fine-f)*100}
        rows.append(result)
    output={'kind':'Two-point diagnostic, not fixed acceptance or external event validation',
            'ephemeris_sha256':EPHEM_SHA256,'hours':len(data),'observer_m':2,
            'earth_radius_km':a.earth_radius_km,
            'horizon_file_sha256':hashlib.sha256(a.horizons.read_bytes()).hexdigest(),
            'limits':['Independent small-angle upper-edge disc sampler, not production disc integrator.',
                      'Newer 2017 terrain is NOT identical to original 2016 reference source.',
                      'Two-point sensitivity cannot replace the unchanged 185-point holdout.'], 'rows':rows}
    a.out.write_text(json.dumps(output,indent=2,allow_nan=False)+'\n');print(json.dumps(rows,indent=2))

if __name__=='__main__':main()
