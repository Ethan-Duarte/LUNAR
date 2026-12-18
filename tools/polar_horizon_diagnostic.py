"""Independent diagnostic spherical-ray horizon calculation; not production code.

Uses a declared south-polar pixel-centred int16 raster. No SPICE, production
terrain imports, epoch fitting, or changes to the frozen acceptance benchmark.
Requires numpy. LDEM_75S_60M v2 is a newer diagnostic input, NOT the missing
LDEM_85S_060M named by the 2016 illumination map.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import math
from pathlib import Path
import re
import numpy as np

RADIUS_M = 1737400.


def direction_to_xy(xyz, radius=RADIUS_M):
    xyz = np.asarray(xyz, dtype=float)
    denominator = 1 - xyz[..., 2]
    if np.any(denominator <= 0):
        raise ValueError('South stereographic projection excludes the north pole')
    return np.stack((2*radius*xyz[..., 1]/denominator,
                     2*radius*xyz[..., 0]/denominator), axis=-1)


def xy_to_direction(xy, radius=RADIUS_M):
    xy = np.asarray(xy, dtype=float)
    x, y = xy[..., 0], xy[..., 1]
    q = x*x+y*y+4*radius*radius
    return np.stack((4*radius*y/q, 4*radius*x/q,
                     (x*x+y*y-4*radius*radius)/q), axis=-1)


class PolarRaster:
    def __init__(self, raw, pixel_m=60., scale_m=.5, radius_m=RADIUS_M, centre_xy_m=(0.,0.)):
        if raw.ndim != 2 or raw.shape[0] != raw.shape[1] or raw.shape[0] < 2:
            raise ValueError('Square raster with at least two rows required')
        self.raw, self.pixel, self.scale, self.radius = raw, pixel_m, scale_m, radius_m
        self.centre = np.asarray(centre_xy_m, dtype=float)
        if self.centre.shape != (2,) or not np.isfinite(self.centre).all():
            raise ValueError('Finite projected tile centre required')

    def sample(self, xyz):
        xy = direction_to_xy(xyz, self.radius)
        # Symmetric pixel centres: centre of the four central pixels is the pole.
        middle = (self.raw.shape[0]-1)/2
        col = (xy[..., 0]-self.centre[0])/self.pixel+middle
        row = middle-(xy[..., 1]-self.centre[1])/self.pixel
        valid = (col >= 0)&(row >= 0)&(col <= self.raw.shape[1]-1)&(row <= self.raw.shape[0]-1)
        j = np.clip(np.floor(col).astype(int), 0, self.raw.shape[1]-2)
        i = np.clip(np.floor(row).astype(int), 0, self.raw.shape[0]-2)
        dx, dy = col-j, row-i
        v = ((1-dy)*((1-dx)*self.raw[i,j]+dx*self.raw[i,j+1])+
             dy*((1-dx)*self.raw[i+1,j]+dx*self.raw[i+1,j+1]))*self.scale
        return np.where(valid, v, np.nan)


def read_native(img, label):
    text = Path(label).read_text()
    def value(key):
        match = re.search(r'^\s*'+key+r'\s*=\s*([^\r\n]+)', text, re.M)
        if not match:raise ValueError('Missing label key '+key)
        return match.group(1).strip().strip('"')
    n, m = int(value('LINES')), int(value('LINE_SAMPLES'))
    if (value('SAMPLE_TYPE') != 'LSB_INTEGER' or int(value('SAMPLE_BITS')) != 16 or
        value('CENTER_LATITUDE').split()[0] != '-90' or
        value('POSITIVE_LONGITUDE_DIRECTION') != 'EAST' or
        value('MAP_PROJECTION_TYPE') != 'POLAR STEREOGRAPHIC' or
        not value('COORDINATE_SYSTEM_NAME').startswith('MEAN EARTH/POLAR AXIS OF DE421')):
        raise ValueError('Unsupported raster encoding, projection or frame')
    pixel = float(value('MAP_SCALE').split()[0])
    radius = float(value('A_AXIS_RADIUS').split()[0])*1000
    if n != m or radius != RADIUS_M or float(value('OFFSET')) != radius:
        raise ValueError('Unsupported dimensions or reference radius')
    for key in ['LINE_PROJECTION_OFFSET', 'SAMPLE_PROJECTION_OFFSET']:
        if float(value(key).split()[0]) != (n-1)/2:
            raise ValueError('Pixel-centre origin does not match the declared convention')
    if Path(img).stat().st_size != n*m*2:
        raise ValueError('Raster size does not match label')
    # Label explicitly distinguishes elevation=DN*scale from planetary radius.
    return PolarRaster(np.memmap(img, dtype='<i2', mode='r', shape=(n,m)),
                       pixel_m=pixel, scale_m=float(value('SCALING_FACTOR')), radius_m=radius)


def trace(sample, lat, lon, height_m=2., az_step_deg=.5, max_range_m=300000., range_step_m=30., distances_m=None):
    values=[lat,lon,height_m,az_step_deg,max_range_m,range_step_m]
    if not all(math.isfinite(v) for v in values) or not -90 <= lat <= 90 or height_m < 0:
        raise ValueError('Invalid site/height/grid inputs')
    if not 0 < az_step_deg <= 360 or abs(360/az_step_deg-round(360/az_step_deg)) > 1e-9 or not 0 < range_step_m <= max_range_m:
        raise ValueError('Invalid angular or distance grid')
    latitude, longitude = np.radians([lat,lon])
    u = np.array([np.cos(latitude)*np.cos(longitude),np.cos(latitude)*np.sin(longitude),np.sin(latitude)])
    east = np.array([-np.sin(longitude),np.cos(longitude),0])
    north = np.cross(u,east)
    ground = float(sample(u))
    if not math.isfinite(ground):raise ValueError('Missing observer terrain')
    distance = (np.arange(range_step_m,max_range_m+range_step_m*1e-9,range_step_m)
                if distances_m is None else np.asarray(distances_m,dtype=float))
    if (distance.ndim != 1 or not len(distance) or not np.isfinite(distance).all() or
        distance[0] <= 0 or np.any(np.diff(distance) <= 0) or distance[-1] > max_range_m):
        raise ValueError('Distance samples must be finite, positive, increasing and within range')
    angle = distance/RADIUS_M
    c, s = np.cos(angle), np.sin(angle)
    horizons, ranges = [], []
    for az in np.arange(round(360/az_step_deg))*az_step_deg:
        bearing = math.radians(az)
        tangent = north*math.cos(bearing)+east*math.sin(bearing)
        directions = c[:,None]*u+s[:,None]*tangent
        z = sample(directions)
        if not np.isfinite(z).all():raise ValueError('Missing terrain along a ray; no silent fallback')
        radial = RADIUS_M+z
        elevation = np.arctan2(radial*c-(RADIUS_M+ground+height_m),radial*s)
        k = int(np.argmax(elevation))
        horizons.append(float(np.degrees(elevation[k])));ranges.append(float(distance[k]/1000))
    return {'groundM':ground,'observerHeightM':height_m,'azStepDeg':az_step_deg,
            'rangeStepM':range_step_m if distances_m is None else None,
            'distanceSampling':'uniform' if distances_m is None else 'explicit caller-supplied grid',
            'distanceSampleCount':len(distance),'maxRangeKm':max_range_m/1000,
            'horizonDeg':horizons,'distanceKm':ranges}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--img', type=Path, required=True)
    p.add_argument('--label', type=Path, required=True)
    p.add_argument('--production', type=Path, required=True)
    p.add_argument('--out', type=Path, required=True)
    p.add_argument('--range-step-m', type=float, default=30.)
    args=p.parse_args()
    raster=read_native(args.img,args.label)
    production=json.loads(args.production.read_text())
    rows=[]
    for site in production['rows']:
        if site['observerHeightM'] != 2:
            raise ValueError('This fixed outlier diagnostic requires the unchanged 2 m observer')
        measured=trace(raster.sample,site['lat'],site['lon'],range_step_m=args.range_step_m)
        delta=np.asarray(measured['horizonDeg'])-site['horizonDeg']
        rows.append({'index':site['index'],'lat':site['lat'],'lon':site['lon'],
                     'diagnostic':measured,'production':site,
                     'difference':{'groundM':measured['groundM']-site['groundM'],
                         'horizonRmsDeg':float(np.sqrt(np.mean(delta*delta))),
                         'horizonMaxAbsDeg':float(np.max(np.abs(delta)))}})
    result={'kind':'Newer native 60 m terrain sensitivity; not acceptance or exact reference replication',
            'source_img_sha256':hashlib.file_digest(args.img.open('rb'),'sha256').hexdigest(),
            'label_sha256':hashlib.sha256(args.label.read_bytes()).hexdigest(),
            'pixel_origin':'zero-based pixel centres at (n-1)/2; not independently cross-registered to a GeoTIFF',
            'limits':['Missing original LDEM_85S_060M; newer input is not identical.',
                      'Terrain, resampling and ray-distance grids differ; no cause is isolated yet.',
                      'Same 2 m observer; no fitting or acceptance-point removal.'], 'rows':rows}
    args.out.parent.mkdir(parents=True,exist_ok=True);args.out.write_text(json.dumps(result,indent=2,allow_nan=False)+'\n')
    print(json.dumps([{'index':r['index'],**r['difference']} for r in rows],indent=2))


if __name__=='__main__':main()
