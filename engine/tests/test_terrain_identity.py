"""Runtime identity checks with synthetic rasters; not lunar scientific validation."""
import copy
import hashlib
import json
import struct
import numpy as np
import pytest
from lunar.precision import RasterWindow,TerrainStack
from lunar.terrain_identity import terrain_input_identity,_values


@pytest.fixture
def window(tmp_path):
    import rasterio
    from rasterio.transform import from_origin
    path=tmp_path/'synthetic.tif'
    with rasterio.open(path,'w',driver='GTiff',height=128,width=128,count=1,dtype='uint16',
        crs='+proj=stere +lat_0=-90 +lat_ts=-90 +lon_0=0 +R=1737400 +units=m +no_defs',
        transform=from_origin(-64000,64000,1000,1000),nodata=0) as ds:
        ds.write(np.full((128,128),400,dtype=np.uint16),1)
        ds.scales=(.5,);ds.offsets=(10.,)
    return RasterWindow(path,-89.8,33,5)


def test_actual_window_identity_is_stable_without_mutation_and_excludes_path_labels(window):
    before=window.values.copy();a=terrain_input_identity(TerrainStack([window]))
    assert a['status']=='computed'
    assert a['manifest']['layers'][0]['datasetScaleOffset']==[.5,10.]
    assert np.all(window.values==210)
    window.path='renamed-path';window.metadata['path']='renamed-label'
    assert terrain_input_identity(TerrainStack([window]))['sha256']==a['sha256']
    np.testing.assert_array_equal(window.values,before)
    serialized=json.dumps(a['manifest'],sort_keys=True,separators=(',',':'),ensure_ascii=True,allow_nan=False).encode('ascii')
    assert hashlib.sha256(serialized).hexdigest()==a['sha256']


def test_sub_float32_precision_change_is_not_discarded(window):
    a=terrain_input_identity(window)
    window.values[0,0]+=2**-40
    assert np.float32(window.values[0,0])==np.float32(210.)
    assert terrain_input_identity(window)['sha256']!=a['sha256']


@pytest.mark.parametrize('change',['inverse','crs','window-origin','scale','layer-order'])
def test_registration_and_precedence_changes_are_distinct(window,change):
    from affine import Affine
    from pyproj import Transformer,CRS
    other=copy.copy(window);other.metadata=copy.deepcopy(window.metadata);other.values=window.values.copy()+1
    stack=TerrainStack([window,other]);a=terrain_input_identity(stack)
    if change=='inverse':window.inverse=Affine.translation(.1,0)*window.inverse
    if change=='crs':
        window.project=Transformer.from_crs(CRS.from_proj4('+proj=longlat +R=1737400'),
            CRS.from_proj4('+proj=stere +lat_0=-90 +R=1737400 +lon_0=1'),always_xy=True)
        window.project.transform(33,-89.8)
    if change=='window-origin':window.metadata['window'][0]+=1
    if change=='scale':window.metadata['scale']=1.
    if change=='layer-order':stack.layers.reverse()
    b=terrain_input_identity(stack)
    assert b['status']=='computed';assert b['sha256']!=a['sha256']


def test_strided_and_opposite_endian_views_preserve_logical_values(window):
    a=terrain_input_identity(window);v=window.values
    padded=np.zeros((v.shape[0]*2,v.shape[1]*2),dtype=np.float64)
    padded[::2,::2]=v;window.values=padded[::2,::2]
    assert terrain_input_identity(window)['sha256']==a['sha256']
    window.values=window.values.astype('>f8')
    assert terrain_input_identity(window)['sha256']==a['sha256']


def test_canonical_nan_signed_zero_and_partial_chunk():
    a=np.array([[1.,-0.,np.nan]],dtype=np.float64)
    a.view(np.uint64)[0,2]=0x7ff8000000000001
    before=a.view(np.uint64).copy();r=_values(a)
    expected=struct.pack('<ddQ',1.,-0.,0x7ff8000000000000)
    assert r['chunkSha256']==[hashlib.sha256(expected).hexdigest()]
    np.testing.assert_array_equal(a.view(np.uint64),before)
    b=a.copy();b.view(np.uint64)[0,2]=0xfff8000000001234
    assert _values(b)==r
    b[0,1]=0.;assert _values(b)['chunkSha256']!=r['chunkSha256']
    large=np.zeros((2,65537),dtype=np.float64)
    assert len(_values(large)['chunkSha256'])==2
    old=_values(large)['chunkSha256'];large[-1,-1]=np.inf
    new=_values(large);assert new['chunkSha256'][-1]!=old[-1];assert new['infinityCount']==1


@pytest.mark.parametrize('bad',['float32','array-shape','nonfinite-affine','empty-stack','callable','subclass'])
def test_unsupported_or_invalid_inputs_remain_unknown(window,bad):
    from affine import Affine
    s=window
    if bad=='float32':window.values=window.values.astype(np.float32)
    if bad=='array-shape':window.metadata['window'][2]+=1
    if bad=='nonfinite-affine':window.inverse=Affine(float('nan'),0,0,0,1,0)
    if bad=='empty-stack':s=TerrainStack([])
    if bad=='callable':s=lambda lon,lat:np.zeros_like(lon)
    if bad=='subclass':
        class DifferentSampler(RasterWindow):pass
        s=object.__new__(DifferentSampler);s.__dict__.update(window.__dict__)
    r=terrain_input_identity(s);assert r['status']=='unavailable';assert r['sha256'] is None


def test_optional_identity_failure_keeps_analysis_outputs(window,tmp_path,monkeypatch):
    from lunar.mission_analysis import Request,analyze
    from lunar.geometry import observer_position
    import lunar.terrain_identity as identity
    req=Request(-89.8,33,dem=window.path,days=1,step_hours=3,terrain_radius_km=5,dist_step_m=1000,az_step_deg=10)
    def vectors(dt):
        observer=observer_position(req.lat,req.lon)
        u=observer/np.linalg.norm(observer)
        return {'sun':observer+u*149600000,'earth':observer+u*384400}
    first=analyze(req,tmp_path,vectors=vectors)
    assert first['site']['study']['terrainInputIdentity']['status']=='computed'
    def fail(values):raise RuntimeError('deliberate fingerprint failure')
    monkeypatch.setattr(identity,'_values',fail)
    second=analyze(req,tmp_path,vectors=vectors)
    assert second['site']['study']['terrainInputIdentity']['status']=='unavailable'
    for key in ('samples','events','metrics','horizon'):
        assert first['site'][key]==second['site'][key]
    a,b=copy.deepcopy(first),copy.deepcopy(second)
    a['site']['study'].pop('terrainInputIdentity');b['site']['study'].pop('terrainInputIdentity')
    assert a==b
    # Optional evidence capture is confined to synthetic test output.
    import os
    if os.getenv('LUNAR_PYTHON_IDENTITY_EXPORT'):
        with open(os.environ['LUNAR_PYTHON_IDENTITY_EXPORT'],'w',encoding='utf-8') as out:
            json.dump(first,out,indent=2,allow_nan=False)
