"""Independent-library registration check of the primary native PDS raster.

Requires rasterio/pyproj plus numpy. Does not fit a shift to reference outcomes or
claim the 2017 raster is identical to the missing 2016 visibility-model input.
"""
import argparse,hashlib,json,math
from pathlib import Path
import numpy as np
import rasterio
from pyproj import CRS,Transformer
try:
    from tools.polar_horizon_diagnostic import read_native,direction_to_xy,xy_to_direction
except ModuleNotFoundError:
    from polar_horizon_diagnostic import read_native,direction_to_xy,xy_to_direction


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--label',type=Path,required=True);p.add_argument('--out',type=Path,required=True)
    a=p.parse_args();img=a.label.with_suffix('.IMG');custom=read_native(img,a.label)
    with rasterio.open(a.label) as ds:
        n=ds.width
        transform=ds.transform
        expected=(-n*custom.pixel/2,custom.pixel,0,n*custom.pixel/2,0,-custom.pixel)
        if ds.shape!=(n,n) or not np.allclose(transform.to_gdal(),expected,rtol=0,atol=1e-6):
            raise ValueError('GDAL transform disagrees with diagnostic pixel-centre convention')
        geographic=CRS.from_proj4('+proj=longlat +R=1737400 +no_defs')
        inverse=Transformer.from_crs(ds.crs,geographic,always_xy=True)
        rows=[]
        for row,col in [(0,0),(0,n-1),(n-1,0),(n-1,n-1),(n//2,n//2),(6746,7951),(7100,7550)]:
            x,y=ds.xy(row,col)
            lon,lat=inverse.transform(x,y)
            radians=np.radians([lat,lon])
            u=np.array([math.cos(radians[0])*math.cos(radians[1]),math.cos(radians[0])*math.sin(radians[1]),math.sin(radians[0])])
            predicted=direction_to_xy(u)
            expected_xy=np.array([(col-(n-1)/2)*custom.pixel,((n-1)/2-row)*custom.pixel])
            raw=int(ds.read(1,window=((row,row+1),(col,col+1)))[0,0])
            predicted_height=float(custom.sample(xy_to_direction(expected_xy)))
            rows.append({'row':row,'col':col,'gdalXYM':[x,y],'projectedDifferenceM':float(np.max(np.abs(predicted-expected_xy))),
                         'rawDN':raw,'heightM':raw*.5,'heightDifferenceM':predicted_height-raw*.5})
        report={'kind':'Independent GDAL/PROJ parsing of primary PDS metadata and selected raster pixels',
                'affineRegistrationStatus':'PASS',
                'driver':ds.driver,'rasterio':rasterio.__version__,'gdal':rasterio.__gdal_version__,
                'shape':ds.shape,'gdalTransform':transform.to_gdal(),'crsWkt':ds.crs.to_wkt(),
                'rawScale':ds.scales[0],'radiusOffsetM':ds.offsets[0],'nodataDN':ds.nodata,
                'labelSha256':hashlib.sha256(a.label.read_bytes()).hexdigest(),
                'imgSha256':hashlib.file_digest(img.open('rb'),'sha256').hexdigest(),'rows':rows,
                'limits':{'maxProjectedDifferenceM':1e-6,'maxHeightDifferenceM':1e-6},
                'scope':'Checks registration and encoding against independent library interpretation; not external lunar control points, old-source identity, horizon agreement or mission validation.'}
    passed=all(r['projectedDifferenceM']<=1e-6 and abs(r['heightDifferenceM'])<=1e-6 for r in rows)
    report['status']='PASS' if passed else 'FAIL'
    report['projectionRoundtripStatus']=report['status']
    a.out.write_text(json.dumps(report,indent=2,allow_nan=False)+'\n')
    print(json.dumps({'status':report['status'],'maxProjectedDifferenceM':max(r['projectedDifferenceM'] for r in rows),
                      'maxHeightDifferenceM':max(abs(r['heightDifferenceM']) for r in rows)},indent=2))
    raise SystemExit(0 if passed else 2)

if __name__=='__main__':main()
