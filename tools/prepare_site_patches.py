"""Regenerate site-centred browser terrain from primary LOLA / SLDEM2015 data.

The existing patch index supplies requested locations/resolutions, never heights.
PDS raw image windows are fetched with checked byte ranges; GeoTIFF windows use
the LUNAR range reader. Partial source transfers have per-window hashes, not an
invented checksum for the entire remote source. Requires scipy and pyproj too.
"""
from __future__ import annotations
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import math
from pathlib import Path
import re
import sys
from urllib.request import Request, urlopen
from PIL import Image
from contextlib import ExitStack

import numpy as np
import rasterio
from rasterio.windows import Window
from scipy.ndimage import map_coordinates
from pyproj import CRS, Transformer

from prepare_polar_products import ROOT, sha
sys.path.insert(0, str(ROOT / 'engine'))
from scripts.fetch_validation_data import RangeFile

RADIUS = 1737400.
CACHE = ROOT / 'engine/data/direct_sources'
PDS = 'https://imbrium.mit.edu/DATA/'
SOURCES = {}
WINDOWS = {}


def coordinates(lat, lon, size, pixel):
    lat, lon = np.radians([lat, lon])
    up = np.array([np.cos(lat)*np.cos(lon), np.cos(lat)*np.sin(lon), np.sin(lat)])
    east = np.array([-np.sin(lon), np.cos(lon), 0])
    north = np.cross(up, east)
    x, y = np.meshgrid((np.arange(size)+.5-size/2)*pixel,
                       (size/2-np.arange(size)-.5)*pixel)
    denominator = (2*RADIUS)**2 + x*x+y*y
    xyz = ((4*RADIUS*x)[..., None]*east + (4*RADIUS*y)[..., None]*north +
           ((2*RADIUS)**2-x*x-y*y)[..., None]*up) / denominator[..., None]
    return np.degrees(np.arcsin(xyz[..., 2])), np.degrees(np.arctan2(xyz[..., 1], xyz[..., 0]))


def label(url):
    path = CACHE / url.rsplit('/', 1)[1]
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(urlopen(url, timeout=45).read())
    text = path.read_text()
    def number(key):
        match = re.search(r'^\s*'+key+r'\s*=\s*([-+\d.eE]+)', text, re.M)
        if not match:
            raise ValueError('Missing PDS label field '+key)
        return float(match.group(1))
    SOURCES[url] = dict(url=url, sha256=sha(path))
    return number, text


def ranged(url, begin, end, total):
    key = hashlib.sha256(f'{url}:{begin}:{end}'.encode()).hexdigest()
    path = CACHE / 'ranges' / key
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists() and path.stat().st_size != end - begin + 1:
        raise IOError(f'Partial cache file: {path}')
    if not path.exists():
        request = Request(url+f'?lunar_patch_bytes={begin}-{end}', headers={'Range':f'bytes={begin}-{end}'})
        for attempt in range(3):
            try:
                with urlopen(request, timeout=60) as response:
                    if response.status != 206 or response.headers.get('Content-Range') != f'bytes {begin}-{end}/{total}':
                        raise IOError('Incorrect source byte range')
                    data = response.read()
                if len(data) != end-begin+1:
                    raise IOError('Incomplete source byte range')
                temporary=path.with_suffix('.part');temporary.write_bytes(data);temporary.replace(path)
                break
            except Exception:
                if attempt == 2:
                    raise
    WINDOWS[key] = dict(url=url, first_byte=begin, last_byte=end, source_bytes=total, sha256=sha(path))
    return path.read_bytes()


def raw_sample(url, rows, cols, shape, dtype, factor):
    height, width = shape
    top=max(0,int(np.floor(rows.min()))-1);bottom=min(height,int(np.ceil(rows.max()))+2)
    left=max(0,int(np.floor(cols.min()))-1);right=min(width,int(np.ceil(cols.max()))+2)
    if bottom<=top or right<=left:
        return np.full(rows.shape,np.nan)
    item=np.dtype(dtype).itemsize; stride=width*item; total=height*stride
    # Align row groups so inner/outer crops and nearby sites reuse byte windows.
    starts=list(range((top // 64) * 64,bottom,64))
    def block(row):
        stop=min(height,row+64)
        data=ranged(url,row*stride,stop*stride-1,total)
        return np.frombuffer(data,dtype=dtype).reshape(stop-row,width)[max(0,top-row):bottom-row,left:right].copy()
    with ThreadPoolExecutor(max_workers=6) as pool:
        crop=np.concatenate(list(pool.map(block,starts)))
    valid=np.isfinite(crop)&(crop>-1e20)&(crop>-32768 if dtype=='<i2' else True)
    crop=crop.astype('float32')*factor;crop[~valid]=np.nan
    sampled=map_coordinates(crop,[rows-top,cols-left],order=1,mode='nearest',prefilter=False)
    inside=(rows>=-.5)&(rows<height-.5)&(cols>=-.5)&(cols<width-.5)
    return np.where(inside,sampled,np.nan)


def sldem(latitudes, longitudes, nearest=False):
    result=np.full(latitudes.shape,np.nan,dtype='float32')
    seams=np.zeros(latitudes.shape,dtype=bool)
    longitude=longitudes%360
    # Tile ownership follows the source image edges, not the site centre.
    lat_band=np.floor(latitudes/30).astype(int)*30
    lon_band=np.floor(longitude/45).astype(int)*45
    # Each source tile is exactly 30 x 45 degrees.
    tiles = (lat_band // 30 + 2) * 8 + lon_band // 45
    for tile in np.unique(tiles):
        south, west = (tile // 8 - 2) * 30, (tile % 8) * 45
        if south < -60 or south >=60:
            continue
        north=south+30;east=west+45
        def latitude_name(value): return f'{abs(value):02d}'+('N' if value>=0 else 'S')
        name=f'SLDEM2015_512_{latitude_name(south)}_{latitude_name(north)}_{west:03d}_{east:03d}_FLOAT'
        # The published southern tile bordering the equator uses 00S.
        if south<0 and north==0:
            name=name.replace('_00N_', '_00S_')
        stem=PDS+'SLDEM2015/TILES/FLOAT_IMG/'+name
        get,text=label(stem+'.LBL')
        if 'PC_REAL' not in text or get('SAMPLE_BITS')!=32:
            raise ValueError('Unexpected SLDEM sample representation')
        height,width=int(get('LINES')),int(get('LINE_SAMPLES'))
        mask=(lat_band==south)&(lon_band==west)
        rows=(north-latitudes[mask])*512-.5;cols=(longitude[mask]-west)*512-.5
        if nearest:
            rows=np.rint(rows);cols=np.rint(cols)
        else:
            seams[mask]=(rows<0)|(rows>height-1)|(cols<0)|(cols>width-1)
        result[mask]=raw_sample(stem+'.IMG',rows,cols,(height,width),'<f4',1000)
    # A bilinear stencil may straddle two source tiles. Fetch its four actual
    # pixel centres from their owning tiles instead of clamping at that seam.
    if not nearest and seams.any():
        rr=(60-latitudes[seams])*512-.5;cc=longitude[seams]*512-.5
        r0=np.floor(rr);c0=np.floor(cc);dy=rr-r0;dx=cc-c0
        blended=np.zeros(rr.shape,dtype='float64')
        for oy,ox,weight in [(0,0,(1-dy)*(1-dx)),(0,1,(1-dy)*dx),(1,0,dy*(1-dx)),(1,1,dy*dx)]:
            centre_lat=60-(r0+oy+.5)/512
            centre_lon=((c0+ox+.5)/512)%360
            blended+=sldem(centre_lat,centre_lon,nearest=True)*weight
        result[seams]=blended
    return result


def polar_raw(latitudes,longitudes,hemisphere='S'):
    stem=PDS+f'LOLA_GDR/POLAR/IMG/LDEM_60{hemisphere}_60M'
    get,text=label(stem+'.LBL')
    if 'LSB_INTEGER' not in text or get('SAMPLE_BITS')!=16:
        raise ValueError('Unexpected LOLA sample representation')
    phi=np.radians(latitudes);lam=np.radians(longitudes)
    pole = get('CENTER_LATITUDE')
    if pole != (90 if hemisphere == 'N' else -90) or get('CENTER_LONGITUDE') != 0:
        raise ValueError('Unexpected polar projection')
    sign = np.sign(pole)
    rho = 2*RADIUS*np.tan(np.pi/4-sign*phi/2)
    x = rho*np.sin(lam)
    y = -sign*rho*np.cos(lam)
    rows=get('LINE_PROJECTION_OFFSET')-y/get('MAP_SCALE')
    cols=get('SAMPLE_PROJECTION_OFFSET')+x/get('MAP_SCALE')
    return raw_sample(stem+'.IMG',rows,cols,(int(get('LINES')),int(get('LINE_SAMPLES'))),'<i2',get('SCALING_FACTOR'))


def tiff_sample(dataset,latitudes,longitudes):
    transform=Transformer.from_crs(CRS.from_proj4('+proj=longlat +R=1737400 +no_defs'),dataset.crs,always_xy=True)
    x,y=transform.transform(longitudes,latitudes)
    inverse=~dataset.transform
    cols=inverse.a*x+inverse.b*y+inverse.c-.5
    rows=inverse.d*x+inverse.e*y+inverse.f-.5
    top=max(0,int(np.floor(rows.min()))-1);left=max(0,int(np.floor(cols.min()))-1)
    bottom=min(dataset.height,int(np.ceil(rows.max()))+2);right=min(dataset.width,int(np.ceil(cols.max()))+2)
    if bottom<=top or right<=left:
        return np.full(rows.shape,np.nan)
    crop=dataset.read(1,window=Window(left,top,right-left,bottom-top),masked=True).astype('float32').filled(np.nan)
    return map_coordinates(crop,[rows-top,cols-left],order=1,mode='constant',cval=np.nan,prefilter=False)


FINE_URL = 'https://pgda.gsfc.nasa.gov/data/LOLA_20mpp/LDEM_80S_20MPP_ADJ.TIF'
FINE_BYTES = 2696082051
EIGHTY_URL = 'https://pgda.gsfc.nasa.gov/data/LOLA_20mpp/LDEM_80S_80MPP_ADJ.TIF'
EIGHTY_DIGEST = '82030dcbdd7c4bb0c7d858e9b4b293b9f2cda5a543ba31ec0f42784bd6beee5a'
EIGHTY_BYTES = 189158392


def adjusted_eighty():
    """Recover a verified 80 m GeoTIFF without rebuilding other polar products."""
    path = CACHE / EIGHTY_URL.rsplit('/', 1)[1]
    if path.exists():
        if sha(path) != EIGHTY_DIGEST:
            raise ValueError(f'Wrong SHA-256, check cached source: {path}')
        return path
    CACHE.mkdir(parents=True, exist_ok=True)
    block = 4 * 1024**2

    def read(start):
        with RangeFile(EIGHTY_URL, EIGHTY_BYTES, block_size=block) as image:
            image.seek(start)
            return image.read(block)

    temp = path.with_suffix('.patch.part')
    try:
        with ThreadPoolExecutor(max_workers=4) as pool, temp.open('wb') as target:
            for piece in pool.map(read, range(0, EIGHTY_BYTES, block)):
                target.write(piece)
        if temp.stat().st_size != EIGHTY_BYTES or sha(temp) != EIGHTY_DIGEST:
            raise ValueError('Wrong SHA-256 for adjusted 80 m source')
        temp.replace(path)
    finally:
        temp.unlink(missing_ok=True)
    return path


def broad_heights(lat, lon, polar):
    """Use the source field at each pixel, including patches crossing 60 degrees."""
    values = np.full(lat.shape, np.nan, dtype='float32')
    sources = []
    middle = np.abs(lat) < 60
    if middle.any():
        values[middle] = sldem(lat[middle], lon[middle])
        sources.append('NASA/PDS SLDEM2015 (512 pixels/degree)')
    for sign, hemisphere in [(1, 'N'), (-1, 'S')]:
        # At the edge the SLDEM bilinear footprint may extend beyond the grid.
        mask = (sign * lat >= 60 - .5/512) & ~np.isfinite(values)
        if mask.any():
            values[mask] = polar_raw(lat[mask], lon[mask], hemisphere)
            sources.append(PDS+f'LOLA_GDR/POLAR/IMG/LDEM_60{hemisphere}_60M.IMG')
    if polar is not None and np.min(lat) < -79:
        high = tiff_sample(polar, lat, lon)
        if np.isfinite(high).any():
            values = np.where(np.isfinite(high), high, values)
            sources.append(EIGHTY_URL)
    return values, '; '.join(sources)


def average_footprint(values, size):
    """Reduce nine equal-area projected subsamples and preserve missing coverage."""
    return values.reshape(size, 3, size, 3).mean(axis=(1, 3), dtype=np.float64)


def save_patch(entry, spec, values, pixel, source, folder):
    valid = np.isfinite(values)
    if not valid.any():
        raise ValueError('No primary-source coverage for '+entry['id'])
    # Each fine patch has a local zero to preserve 10 cm coding. Missing = 0.
    scale = .1 if pixel == 20 else .5
    offset = math.floor(float(values[valid].min())) - 1 if pixel == 20 else -10000
    codes = np.zeros(values.shape, dtype='uint16')
    number = np.rint((values[valid] - offset) / scale)
    if np.any((number < 1) | (number > 65535)):
        raise ValueError('Patch height range is not encodable')
    codes[valid] = number.astype('uint16')
    rgb = np.stack((codes >> 8, codes & 255, np.zeros_like(codes)), axis=-1).astype('uint8')
    path = folder / spec['file']
    Image.fromarray(rgb).save(path)
    spec['sampling'] = ('3 x 3 projected footprint mean of bilinear samples' if pixel == 160
                        else 'Bilinear at pixel centre')
    spec.update(source=source, nodata_fraction=float(1-valid.mean()),
                min_m=round(float(number.min()) * scale + offset, 1),
                max_m=round(float(number.max()) * scale + offset, 1))
    if spec is entry:
        entry.update(height_scale_m=scale, height_offset_m=offset)
    return dict(file=spec['file'],sha256=sha(path),pixel_m=pixel,sampling=spec['sampling'],
                valid_fraction=float(valid.mean()),source=source)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--only', nargs='+', help='Build selected patch ids; default all')
    options = parser.parse_args()
    folder = ROOT / 'frontend/public/data/patches'
    index_path = folder / 'patches.json'
    index = json.loads(index_path.read_text())
    selected = [e for e in index['patches'] if not options.only or e['id'] in options.only]
    if options.only and set(options.only) - {e['id'] for e in selected}:
        parser.error('Unknown patch id')
    report_path = ROOT / 'development/rc1/terrain/site_patch_build.json'
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report = json.loads(report_path.read_text()) if options.only and report_path.exists() else {'patches': {}}
    blocks = {}

    def opener(path, mode='rb'):
        if path != FINE_URL:
            raise FileNotFoundError(path)
        stream = RangeFile(FINE_URL, FINE_BYTES)
        stream.blocks = blocks
        return stream

    with ExitStack() as stack:
        stack.enter_context(rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR'))
        fine = polar = None
        if any(e.get('pixel_m') == 20 for e in selected):
            fine = stack.enter_context(rasterio.open(FINE_URL, opener=opener))
        if any(e['lat'] < -77 and e.get('pixel_m') != 20 for e in selected):
            polar = stack.enter_context(rasterio.open(adjusted_eighty()))
            report['adjusted_80m'] = dict(url=EIGHTY_URL, sha256=EIGHTY_DIGEST)
        for entry in selected:
            outputs = []
            for spec in [entry, entry['outer']] if entry.get('outer') else [entry]:
                size = spec.get('size', index['size'])
                pixel = spec.get('pixel_m', index['pixel_m'])
                # At 160 m the original pixel centre alone can pick up a solitary
                # native (~60 m) peak. Integrate across the projected footprint.
                subdivision = 3 if pixel == 160 else 1
                lat, lon = coordinates(entry['lat'],entry['lon'],size*subdivision,pixel/subdivision)
                if pixel == 20:
                    values = tiff_sample(fine, lat, lon)
                    source = FINE_URL
                else:
                    values, source = broad_heights(lat, lon, polar)
                if subdivision == 3:
                    values = average_footprint(values, size)
                outputs.append(save_patch(entry, spec, values, pixel, source, folder))
            entry['generator'] = 'tools/prepare_site_patches.py'
            report['patches'][entry['id']] = outputs
            labels = {v['url']: v for v in report.get('source_labels', [])}
            labels.update(SOURCES)
            windows = {(v['url'], v['first_byte'], v['last_byte']): v for v in report.get('source_windows', [])}
            windows.update({(v['url'], v['first_byte'], v['last_byte']): v for v in WINDOWS.values()})
            fetched = {v['block']: v for v in report.get('fine_tiff', {}).get('fetched_blocks', [])}
            fetched.update({k:dict(block=k,sha256=hashlib.sha256(v).hexdigest()) for k,v in blocks.items()})
            report.update(generator='tools/prepare_site_patches.py',
                          source_labels=[labels[k] for k in sorted(labels)],
                          source_windows=[windows[k] for k in sorted(windows)],
                          fine_tiff=dict(url=FINE_URL,size_bytes=FINE_BYTES,block_bytes=262144,
                                         fetched_blocks=[fetched[k] for k in sorted(fetched)],
                                         note='Selected byte ranges only. No full source checksum.'))
            report_path.write_text(json.dumps(report,indent=2)+'\n')
            index_path.write_text(json.dumps(index,indent=2)+'\n')
            print('PATCH',entry['id'],flush=True)


if __name__ == '__main__':
    main()
