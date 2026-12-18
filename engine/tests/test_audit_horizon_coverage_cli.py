"""Exercise the public command with local synthetic GeoTIFFs and no kernels."""
import json
from pathlib import Path
import subprocess
import sys

import numpy as np
import pytest
import rasterio
from rasterio.transform import from_origin

SCRIPT = Path(__file__).resolve().parents[1] / 'scripts' / 'audit_horizon_coverage.py'


def invoke(tmp_path, dem, *args):
    return subprocess.run(
        [sys.executable, str(SCRIPT), '--dem', str(dem), '--lat', '-90',
         '--lon', '0', '--terrain-radius-km', '5', '--az-step-deg', '10',
         '--dist-step-m', '1000', *args],
        cwd=tmp_path, capture_output=True, text=True, check=False, timeout=30,
    )


@pytest.mark.parametrize('sampling', ['nearest', 'adaptive'])
@pytest.mark.parametrize('coverage', ['complete', 'partial', 'empty'])
def test_cli_reports_coverage_even_if_site_or_rays_are_missing(tmp_path, sampling, coverage):
    dem = tmp_path / 'synthetic.tif'
    data = np.full((100, 100), 40, dtype=np.int16)
    if coverage == 'partial':
        data[:, 56:] = -9999
    if coverage == 'empty':
        data.fill(-9999)
    with rasterio.open(
        dem, 'w', driver='GTiff', width=100, height=100, count=1, dtype='int16',
        crs='+proj=stere +lat_0=-90 +lat_ts=-90 +lon_0=0 +R=1737400 +units=m +no_defs',
        transform=from_origin(-10000, 10000, 200, 200), nodata=-9999,
    ) as dataset:
        dataset.write(data, 1)
        dataset.scales = (.5,)
        dataset.offsets = (10.,)
    result = invoke(tmp_path, dem, '--sampling', sampling)
    assert result.returncode == 0, result.stderr
    payload = json.loads(result.stdout, parse_constant=lambda x: pytest.fail(f'Invalid JSON constant {x}'))
    assert payload['schema'] == 'lunar-dem-coverage-audit-1'
    assert payload['sampling']['mode'] == sampling
    assert payload['dem']['filename'] == dem.name
    assert payload['dem']['scale'] == .5 and payload['dem']['offset'] == 10.
    assert 'nodata' in payload['dem']['mask_flags'] and payload['dem']['crs_wkt']
    assert payload['site']['elevation_m'] == (None if coverage == 'empty' else 30.)
    receipt = payload['sampling_coverage']
    assert receipt['sample_distances_km'] == [1., 2., 3., 4., 5.]
    assert receipt['ray_count'] == 36 and receipt['sample_count'] == 180
    assert 'metrics' not in payload and 'alt_deg' not in payload
    if coverage == 'complete':
        assert receipt['complete_ray_count'] == 36 and receipt['missing_count'] == 0
    elif coverage == 'empty':
        assert receipt['empty_ray_count'] == 36 and receipt['valid_count'] == 0
    else:
        assert receipt['partial_ray_count'] > 0 and receipt['complete_ray_count'] > 0
        assert any(ray['missing_sample_runs'] for ray in receipt['rays'])


def test_invalid_dem_has_error_status_and_no_json(tmp_path):
    dem = tmp_path / 'invalid.tif'
    dem.write_text('not a GeoTIFF', encoding='utf-8')
    result = invoke(tmp_path, dem)
    assert result.returncode == 1
    assert result.stdout == '' and 'Coverage audit failed' in result.stderr


@pytest.mark.parametrize('surface', ['flat', 'sloped', 'mask-edge', 'empty'])
def test_same_grid_comparison(tmp_path, surface):
    dem = tmp_path / 'comparison.tif'
    data = np.full((100, 100), 40, dtype=np.int16)
    if surface == 'sloped':
        data += np.arange(100, dtype=np.int16)[None, :] * 4
    if surface == 'mask-edge':
        # This edge crosses the bilinear support of several otherwise valid nearest samples.
        data[:, 55:] = -9999
    if surface == 'empty':
        data.fill(-9999)
    with rasterio.open(
        dem, 'w', driver='GTiff', width=100, height=100, count=1, dtype='int16',
        crs='+proj=stere +lat_0=-90 +lat_ts=-90 +lon_0=0 +R=1737400 +units=m +no_defs',
        transform=from_origin(-10000, 10000, 200, 200), nodata=-9999,
    ) as dataset:
        dataset.write(data, 1)
        dataset.scales = (.5,)
        dataset.offsets = (10.,)
    result = invoke(tmp_path, dem, '--sampling', 'compare')
    assert result.returncode == 0, result.stderr
    report = json.loads(result.stdout)
    coverage = report['sampling_coverage']
    compare = report['sampler_comparison']
    assert coverage['sample_distances_km'] == [1., 2., 3., 4., 5.]
    assert sum(compare[k] for k in ('both_valid_count', 'both_missing_count',
                                   'bilinear_only_count', 'nearest_only_count')) == 180
    assert compare['both_valid_count'] + compare['bilinear_only_count'] == coverage['valid_count']
    assert [r['azimuth_deg'] for r in compare['rays']] == [r['azimuth_deg'] for r in coverage['rays']]
    assert compare['bilinear_only_count'] == 0
    if surface == 'empty':
        assert compare['both_missing_count'] == 180
        assert all(r['max_abs_height_difference_m'] is None for r in compare['rays'])
    elif surface == 'mask-edge':
        assert compare['nearest_only_count'] > 0
        assert all(0 <= i < 5 for r in compare['rays'] for i in r['nearest_only_indices'])
    else:
        assert compare['both_valid_count'] == 180
        peak_difference = max(r['max_abs_height_difference_m'] for r in compare['rays'])
        # A 2 m change per column bounds the nearest versus bilinear difference to 1 m.
        assert peak_difference < 1e-10 if surface == 'flat' else 0 < peak_difference <= 1.000000001
