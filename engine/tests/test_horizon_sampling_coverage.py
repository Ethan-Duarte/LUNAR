"""Discrete-sample diagnostics on synthetic terrain, not lunar validation."""
import json,os
from pathlib import Path
import numpy as np
import pytest
from lunar.terrain import Horizon,compute_horizon,smooth_horizon
from lunar.geometry import MOON_RADIUS_KM
from lunar.mission_analysis import Request,calculate_series,analyze

def gap_sampler(missing_by_ray):
    calls=[]
    def sample(lon,lat):
        i=len(calls);calls.append((lon.copy(),lat.copy()));z=np.zeros_like(lon)
        z[missing_by_ray[i]]=np.nan
        return z
    return sample,calls

def test_discrete_runs_counts_empty_rays_and_serialization():
    sample,calls=gap_sampler([[],[0,2,3],list(range(6)),[5]])
    dist=np.arange(1,7)*.1
    h=compute_horizon(-89,20,sample,observer_height_m=0,radius_km=.6,az_step_deg=90,distances_km=dist)
    e=h.sampling_coverage
    assert len(calls)==4
    assert e['valid_count']==14 and e['missing_count']==10 and e['sample_count']==24
    assert e['valid_fraction']==h.coverage_fraction==14/24
    assert e['complete_ray_count']==1 and e['empty_ray_count']==1
    assert [r['valid_count'] for r in e['rays']]==[6,3,0,5]
    assert [(r['start_index'],r['end_exclusive_index']) for r in e['rays'][1]['missing_sample_runs']]==[(0,1),(2,4)]
    assert e['rays'][1]['missing_sample_runs'][1]['last_sample_distance_km']==dist[3]
    assert np.isnan(h.alt_deg[2]);assert np.isnan(h.distance_km[2])
    assert json.loads(json.dumps(e,allow_nan=False))==e
    if os.environ.get('LUNAR_HORIZON_COVERAGE_EXPORT'):Path(os.environ['LUNAR_HORIZON_COVERAGE_EXPORT']).write_text(json.dumps(e,indent=2,allow_nan=False)+'\n')

def test_valid_flat_geometry_remains_analytic_and_reports_complete_samples():
    h=compute_horizon(-90,0,lambda lon,lat:np.zeros_like(lon),observer_height_m=0,radius_km=1,step_m=100,az_step_deg=90)
    expected=-np.degrees(.1/(2*MOON_RADIUS_KM))
    np.testing.assert_allclose(h.alt_deg,expected,atol=1e-8,rtol=0)
    assert h.distance_km==[.1]*4
    e=h.sampling_coverage;assert e['complete_ray_count']==4 and e['missing_count']==0
    assert all(r['missing_sample_runs']==[] for r in e['rays'])

def test_nonuniform_distances_are_samples_not_continuous_coverage():
    sample,_=gap_sampler([[1],[1],[1],[1]])
    h=compute_horizon(-90,0,sample,radius_km=5,az_step_deg=90,distances_km=[.1,.2,5.])
    e=h.sampling_coverage;assert e['sample_distances_km']==[.1,.2,5.]
    assert e['valid_fraction']==2/3
    assert e['rays'][0]['missing_sample_runs']==[{'start_index':1,'end_exclusive_index':2,'first_sample_distance_km':.2,'last_sample_distance_km':.2}]
    assert any('different from distance' in text for text in e['limits'])

def test_legacy_and_smooth_horizons_do_not_invent_sampling_receipts():
    assert Horizon([0],[0],1.,'legacy',0.).sampling_coverage is None
    assert smooth_horizon().sampling_coverage is None

def test_clustered_missing_samples_above_scalar_gate_remain_visible_without_changing_gate():
    sample,_=gap_sampler([[50],[],[],[]])
    h=compute_horizon(-90,0,sample,radius_km=10,az_step_deg=90,distances_km=np.arange(1,101)*.1)
    assert h.coverage_fraction==399/400
    assert h.sampling_coverage['rays'][0]['missing_count']==1
    with pytest.raises(RuntimeError,match='vector callback reached'):
        calculate_series(Request(lat=-90,lon=0,days=1,step_hours=6),h,0.,lambda dt:(_ for _ in ()).throw(RuntimeError('vector callback reached')))
    sample,_=gap_sampler([[50,51,52],[],[],[]])
    low=compute_horizon(-90,0,sample,radius_km=10,az_step_deg=90,distances_km=np.arange(1,101)*.1)
    assert low.coverage_fraction==397/400
    with pytest.raises(ValueError,match='horizon incomplete'):
        calculate_series(Request(lat=-90,lon=0,days=1,step_hours=6),low,0.,lambda dt:pytest.fail('gate changed'))

def test_actual_analysis_report_serializes_coverage_and_retains_metrics(tmp_path):
    from test_model_assumptions import make_dem
    request=Request(-89.2,33,dem=str(make_dem(tmp_path)),days=1,step_hours=6,
                    terrain_radius_km=5,dist_step_m=1000,az_step_deg=10)
    vectors=lambda dt:{'sun':np.array([1e8,0,0]),'earth':np.array([384400.,0,0])}
    out=analyze(request,tmp_path,vectors=vectors,sampler=lambda lon,lat:np.zeros_like(lon))
    exported=json.loads(json.dumps(out,allow_nan=False));h=exported['site']['horizon'];e=h['sampling_coverage']
    assert e['ray_count']==36 and e['valid_fraction']==h['coverage_fraction']==1.
    assert e['complete_ray_count']==36 and e['empty_ray_count']==0
    assert e['valid_count']==e['sample_count']==sum(r['sample_count'] for r in e['rays'])
    assert len(exported['site']['samples'])==5

@pytest.mark.parametrize('distances',[[np.nan],[np.inf],[],[.2,.1],[0,.1],[[.1,.2]]])
def test_invalid_distance_grid_cannot_create_invalid_diagnostic_json(distances):
    with pytest.raises(ValueError,match='Terrain distances'):
        compute_horizon(-90,0,lambda lon,lat:pytest.fail('Invalid grid must fail before sampling'),radius_km=1,distances_km=distances)
