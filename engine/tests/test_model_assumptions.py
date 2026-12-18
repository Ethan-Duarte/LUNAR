"""Software contract checks with synthetic terrain/vectors/kernels, not SPICE validation."""
import hashlib
import json
from pathlib import Path
import numpy as np
import pytest
from lunar.geometry import KERNELS, MOON_RADIUS_KM
from lunar.mission_analysis import Request, analyze, SUN_RADIUS_KM, EARTH_RADIUS_KM
from lunar.model_assumptions import ephemeris_assumptions, model_assumptions


def test_injected_provider_does_not_inherit_spice_claims():
    e=ephemeris_assumptions(frame='MOON_ME',correction='LT+S',locus='OBSERVER')
    assert e['source']=='injected-vector-provider'
    assert e['frame'] is e['aberrationCorrection'] is e['kernelSha256'] is None


def test_manifest_uses_executed_radii_and_preserves_unknowns():
    r=Request(-89,0,step_hours=5)
    series={'start_utc':'2026-11-14T00:00:00Z','end_utc':'2026-11-15T00:00:00Z','sample_count':6}
    e=ephemeris_assumptions()
    m=model_assumptions(r,series,e,sun_radius_km=SUN_RADIUS_KM,earth_radius_km=EARTH_RADIUS_KM)
    assert m['bodyRadiiKm']=={'moonReference':MOON_RADIUS_KM,'sun':SUN_RADIUS_KM,'earth':6371.}
    assert m['timeGrid']['sampleCount']==6
    assert m['terrain']['identitySha256'] is None
    e['source']='changed after report'
    assert m['ephemeris']['source']=='injected-vector-provider'
    assert json.loads(json.dumps(m,allow_nan=False))==m


def test_hashes_input_bytes_without_claiming_authoritative_identity(tmp_path):
    for name in KERNELS:(tmp_path/name).write_bytes(('synthetic '+name).encode())
    e=ephemeris_assumptions(tmp_path,frame='F',correction='C',locus='L')
    assert e['kernelHashStatus']=='input-files-hashed-not-authoritatively-verified'
    assert e['kernelSha256']=={n:hashlib.sha256(('synthetic '+n).encode()).hexdigest() for n in KERNELS}


class FakeSpice:
    """Records API arguments; does not emulate or validate actual SPICE astronomy."""
    def __init__(self):self.calls=[];self.cleared=False
    def str2et(self,value):return 0.
    def spkcpo(self,target,et,frame,locus,correction,observer,centre,observer_frame):
        self.calls.append((frame,locus,correction,centre,observer_frame))
        up=observer/np.linalg.norm(observer)
        return np.r_[up*(149600000. if target=='SUN' else 384400.),np.zeros(3)],0.
    def pxform(self,*args):return np.eye(3)
    def kclear(self):self.cleared=True


def make_dem(tmp_path):
    import rasterio
    from rasterio.transform import from_origin
    dem=tmp_path/'synthetic.tif'
    with rasterio.open(dem,'w',driver='GTiff',height=410,width=410,count=1,dtype='float32',
         crs='+proj=stere +lat_0=-90 +lat_ts=-90 +lon_0=0 +R=1737400 +units=m +no_defs',
         transform=from_origin(-205000,205000,1000,1000),nodata=-32767) as dst:
        dst.write(np.zeros((410,410),dtype=np.float32),1)
    return dem


@pytest.mark.parametrize('sampling_mode',['fixed','precision','injected'])
def test_real_analysis_pipeline_serializes_executed_spice_contract(tmp_path,monkeypatch,sampling_mode):
    import lunar.mission_analysis as mission
    spice=FakeSpice()
    monkeypatch.setattr(mission,'load_spice',lambda folder:spice)
    folder=tmp_path/'data/kernels';folder.mkdir(parents=True)
    for name in KERNELS:(folder/name).write_text('SYNTHETIC KERNEL FIXTURE '+name)
    req=Request(-89.2,33,dem=str(make_dem(tmp_path)),days=1,step_hours=5,
                terrain_radius_km=5,dist_step_m=1000,az_step_deg=10,
                precision_sampling=sampling_mode=='precision')
    sampler=(lambda lon,lat:np.zeros_like(lon)) if sampling_mode=='injected' else None
    result=analyze(req,tmp_path,sampler=sampler)
    report=json.loads(json.dumps(result,allow_nan=False))
    m=report['site']['study']['modelAssumptions']
    assert m['ephemeris']['source']=='site-specific-SPICE-spkcpo'
    assert m['ephemeris']['frame']=='MOON_ME'
    assert m['ephemeris']['aberrationCorrection']=='LT+S'
    assert m['ephemeris']['frameEvaluationLocus']=='OBSERVER'
    assert set(spice.calls)=={('MOON_ME','OBSERVER','LT+S','MOON','MOON_ME')}
    assert m['timeGrid']['sampleCount']==6
    assert m['bodyRadiiKm']['earth']==EARTH_RADIUS_KM
    identity=report['site']['study']['terrainInputIdentity']
    assert identity['status']==('computed' if sampling_mode=='precision' else 'unavailable')
    assert spice.cleared


def test_failed_provenance_hashing_cleans_up_loaded_spice(tmp_path,monkeypatch):
    import lunar.mission_analysis as mission
    spice=FakeSpice()
    monkeypatch.setattr(mission,'load_spice',lambda folder:spice)
    with pytest.raises(FileNotFoundError):analyze(Request(-89,0),tmp_path)
    assert spice.cleared
