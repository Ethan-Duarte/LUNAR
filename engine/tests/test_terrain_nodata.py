"""Real raster I/O on explicitly synthetic rasters; not lunar-product validation."""
import numpy as np
import pytest
import rasterio
from rasterio.transform import from_origin
from pyproj import CRS, Transformer
from lunar.terrain import load_dem_sampler, compute_horizon
from lunar.precision import RasterWindow, TerrainStack
from lunar.mission_analysis import Request, calculate_series

CRS_TEXT='+proj=stere +lat_0=-90 +lat_ts=-90 +lon_0=0 +R=1737400 +units=m +no_defs'
GEOGRAPHIC=CRS.from_proj4('+proj=longlat +R=1737400 +no_defs')
TRANSFORM=from_origin(-400,400,100,100)

def raster(tmp_path,name='synthetic.tif',*,nodata=None,scale=1.,offset=0.,mask=False,values=None):
    path=tmp_path/name
    a=np.full((8,8),40,dtype='float32') if values is None else values
    with rasterio.open(path,'w',driver='GTiff',width=8,height=8,count=1,dtype='float32',
            crs=CRS_TEXT,transform=TRANSFORM,nodata=nodata) as ds:
        ds.write(a,1);ds.scales=(scale,);ds.offsets=(offset,)
        if mask:
            m=np.full((8,8),255,dtype='uint8');m[3,3]=0;ds.write_mask(m)
    return path

def lonlat(cols,rows):
    x=TRANSFORM.a*(np.asarray(cols)+.5)+TRANSFORM.c
    y=TRANSFORM.e*(np.asarray(rows)+.5)+TRANSFORM.f
    return Transformer.from_crs(CRS_TEXT,GEOGRAPHIC,always_xy=True).transform(x,y)

@pytest.mark.parametrize('nodata',[None,-9999.])
def test_point_sampler_applies_recorded_scale_offset_and_bounds(tmp_path,nodata):
    a=np.full((8,8),40,dtype='float32');a[2,2]=0
    path=raster(tmp_path,nodata=nodata,scale=.5,offset=10.,values=a)
    lon,lat=lonlat([1,2,10],[1,2,1])
    with load_dem_sampler(path) as sample:
        z=sample(lon,lat)
    np.testing.assert_allclose(z[:2],[30.,10.]);assert np.isnan(z[2])

@pytest.mark.parametrize('kind',['sentinel','mask','nonfinite'])
def test_point_and_native_window_preserve_invalid_cells(tmp_path,kind):
    a=np.full((8,8),40,dtype='float32')
    if kind=='sentinel':a[3,3]=-9999.
    if kind=='nonfinite':a[3,3]=np.inf
    path=raster(tmp_path,nodata=-9999. if kind=='sentinel' else None,mask=kind=='mask',values=a)
    lon,lat=lonlat([3,1],[3,1])
    with load_dem_sampler(path) as sample:
        z=sample(lon,lat);assert np.isnan(z[0]);assert z[1]==40
    window=RasterWindow(path,-90,0,1)
    assert np.isnan(window.values[3,3]);assert window.values[1,1]==40
    assert np.isnan(window(lon[:1],lat[:1])[0])
    assert window(lon[1:],lat[1:])[0]==pytest.approx(40)


def test_native_bilinear_gap_and_outside_stay_unknown_then_explicit_coarse_layer_fills(tmp_path):
    path=raster(tmp_path,mask=True,scale=.5,offset=10.)
    fine=RasterWindow(path,-90,0,1)
    lon,lat=lonlat([3.25,10],[3.25,1])
    assert np.isnan(fine(lon,lat)).all()
    coarse=RasterWindow(raster(tmp_path,'coarse.tif',scale=.5,offset=100.),-90,0,1)
    original=fine.values.copy();out=TerrainStack([fine,coarse])(lon,lat)
    assert out[0]==pytest.approx(120.);assert np.isnan(out[1]);np.testing.assert_array_equal(fine.values,original)


def test_valid_native_sloped_plane_interpolates_with_scale_and_offset(tmp_path):
    rows,cols=np.mgrid[:8,:8];a=(2*cols+3*rows).astype('float32')
    window=RasterWindow(raster(tmp_path,values=a,scale=.5,offset=10.),-90,0,1)
    c=np.array([1.25,4.75]);r=np.array([2.25,4.5]);lon,lat=lonlat(c,r)
    # Check interpolation against the analytic plane at actual projected coordinates.
    # Geographic roundtrip residual is a separate registration issue.
    x,y=window.project.transform(lon,lat)
    actual_c=(x+400)/100-.5;actual_r=(400-y)/100-.5
    np.testing.assert_allclose(window(lon,lat),.5*(2*actual_c+3*actual_r)+10,atol=1e-10,rtol=0)


def test_missing_raster_horizon_cannot_produce_mission_series(tmp_path):
    path=raster(tmp_path,values=np.full((8,8),-9999.,dtype='float32'),nodata=-9999.)
    with load_dem_sampler(path) as sample:
        horizon=compute_horizon(-90,0,sample,radius_km=.2,step_m=100,az_step_deg=90)
    assert horizon.coverage_fraction==0.;assert np.isnan(horizon.alt_deg).all()
    with pytest.raises(ValueError,match='horizon incomplete'):
        calculate_series(Request(lat=-90,lon=0),horizon,0.,lambda dt:pytest.fail('Invalid terrain must fail before ephemeris use'))


def test_point_sampler_nonfinite_query_is_unknown_and_valid_query_still_works(tmp_path):
    lon,lat=lonlat([1],[1]);path=raster(tmp_path)
    with load_dem_sampler(path) as sample:
        z=sample(np.array([lon[0],np.nan,np.inf]),np.array([lat[0],lat[0],lat[0]]))
    assert z[0]==40.;assert np.isnan(z[1:]).all()


def test_point_sampler_outside_unmasked_raster_is_not_zero_height(tmp_path):
    path=raster(tmp_path);lon,lat=lonlat([10],[1])
    with load_dem_sampler(path) as sample:
        assert np.isnan(sample(lon,lat)[0])


def test_explicit_validity_mask_takes_precedence_over_nodata_value(tmp_path):
    # A value equal to nodata can be valid when an authoritative mask says so.
    path=raster(tmp_path,nodata=40.,mask=True);lon,lat=lonlat([1,3],[1,3])
    with load_dem_sampler(path) as sample:
        z=sample(lon,lat);assert z[0]==40.;assert np.isnan(z[1])
    window=RasterWindow(path,-90,0,1)
    assert window.values[1,1]==40.;assert np.isnan(window.values[3,3])
