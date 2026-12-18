"""Regression checks for cached row alignment, both poles and tile boundaries."""
import numpy as np
import pytest

import prepare_site_patches as patches
from check_site_assets import join


def test_aligned_windows_cover_partial_last_block(monkeypatch):
    raw = np.arange(131 * 4, dtype='<f4').reshape(131, 4)
    calls = []

    def read(url, start, stop, length):
        calls.append((start, stop))
        assert length == raw.nbytes
        return raw.tobytes()[start:stop+1]

    monkeypatch.setattr(patches, 'ranged', read)
    rows = np.array([67.0, 126.5, 130.0])
    cols = np.array([0., 2.5, 3.])
    sampled = patches.raw_sample('in-memory', rows, cols, raw.shape, '<f4', 1)
    np.testing.assert_allclose(sampled, 4*rows + cols)
    assert sorted(calls) == [(64*16, 128*16-1), (128*16, 131*16-1)]


@pytest.mark.parametrize('hemisphere,sign', [('N', 1), ('S', -1)])
def test_polar_pixel_directions(hemisphere, sign, monkeypatch):
    centre = 15519.5
    label = dict(SAMPLE_BITS=16, CENTER_LATITUDE=90*sign, CENTER_LONGITUDE=0,
                 LINE_PROJECTION_OFFSET=centre, SAMPLE_PROJECTION_OFFSET=centre,
                 LINE_SAMPLES=31040, LINES=31040, MAP_SCALE=60, SCALING_FACTOR=.5)
    monkeypatch.setattr(patches, 'label', lambda url: (label.__getitem__, 'LSB_INTEGER'))

    def sample(url, rows, cols, shape, dtype, factor):
        assert f'60{hemisphere}_60M.IMG' in url
        assert np.sign(rows[0]-centre) == sign
        assert cols[1] > centre
        assert rows[1] == pytest.approx(centre)
        assert cols[0] == pytest.approx(centre)
        assert factor == .5
        return rows

    monkeypatch.setattr(patches, 'raw_sample', sample)
    patches.polar_raw(np.array([61.,61.])*sign, np.array([0.,90.]), hemisphere)


def test_mixed_polar_coverage_uses_actual_pixel_latitude(monkeypatch):
    monkeypatch.setattr(patches, 'sldem', lambda lat, lon: np.full(lat.shape, 25.))
    monkeypatch.setattr(patches, 'polar_raw', lambda lat, lon, h: np.full(lat.shape, 80. if h=='N' else 90.))
    lat = np.array([59., 60., -59., -60.])
    heights, _ = patches.broad_heights(lat, np.zeros_like(lat), None)
    np.testing.assert_equal(heights, [25, 80, 25, 90])


def test_inner_perimeter_coordinates_match_planar_outer_surface():
    y, x = np.indices((12, 12)) - 5.5
    assert join(x + 2*y, 2*x + 4*y, .5) == dict(n=44, max_abs_m=0, p95_abs_m=0, rms_m=0)


def test_corrupt_cached_range_refused(tmp_path, monkeypatch):
    import hashlib

    monkeypatch.setattr(patches, 'CACHE', tmp_path)
    key = hashlib.sha256(b'check:0:7').hexdigest()
    (tmp_path / 'ranges').mkdir()
    (tmp_path / 'ranges' / key).write_bytes(b'broken')
    with pytest.raises(IOError, match='Partial cache'):
        patches.ranged('check', 0, 7, 8)


def test_footprint_mean_of_plane_preserves_nan():
    raw = np.arange(36., dtype='float64').reshape(6, 6)
    np.testing.assert_equal(patches.average_footprint(raw, 2), [[7, 10], [25, 28]])
    raw[2, 2] = np.nan
    np.testing.assert_equal(patches.average_footprint(raw, 2), [[np.nan, 10], [25, 28]])


def test_sldem_equator_and_longitude_wrap_interpolate_four_tiles(monkeypatch):
    label = dict(SAMPLE_BITS=32, LINE_SAMPLES=45*512, LINES=30*512)
    monkeypatch.setattr(patches, 'label', lambda url: (label.__getitem__, 'PC_REAL'))

    def sample(url, rows, cols, shape, dtype, factor):
        assert factor == 1000
        north = 20 if '00N_30N' in url else 0
        east = 2 if '000_045' in url else 0
        return np.full(rows.shape, north + east)

    monkeypatch.setattr(patches, 'raw_sample', sample)
    points = np.array([0., 1/2048, -1/2048])
    np.testing.assert_allclose(patches.sldem(points, points), [11, 16.5, 5.5])


def test_adjusted_dem_refuses_partial_or_wrong_content(monkeypatch, tmp_path):
    import io
    import hashlib

    monkeypatch.setattr(patches, 'CACHE', tmp_path)
    monkeypatch.setattr(patches, 'EIGHTY_BYTES', 5)
    monkeypatch.setattr(patches, 'EIGHTY_DIGEST', hashlib.sha256(b'valid').hexdigest())
    for value in (b'oops', b'wrong'):
        monkeypatch.setattr(patches, 'RangeFile', lambda *a, **kw: io.BytesIO(value))
        with pytest.raises(ValueError, match='SHA-256'):
            patches.adjusted_eighty()
        assert not list(tmp_path.iterdir())
    monkeypatch.setattr(patches, 'RangeFile', lambda *a, **kw: io.BytesIO(b'valid'))
    cached = patches.adjusted_eighty()
    assert cached.read_bytes() == b'valid'
    cached.write_bytes(b'wrong')
    with pytest.raises(ValueError, match='cached source'):
        patches.adjusted_eighty()
