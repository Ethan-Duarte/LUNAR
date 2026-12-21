"""Sensitivity of the height at Eagle to excluding the apparent central bump.
Run after site_control.py. This never alters the model or the measured surface.
"""
import hashlib
import json
from pathlib import Path
import sys
import numpy as np


def fit(x, y, h, low, high):
    mask = (np.hypot(x, y) >= low) & (np.hypot(x, y) < high)
    z = h[mask]
    basis = np.column_stack((np.ones(z.size), x[mask], y[mask]))
    p, _, rank, _ = np.linalg.lstsq(basis, z, rcond=None)
    if rank != 3:
        raise ValueError('Insufficient plane support')
    return dict(inner_m=low, outer_m=high, n=z.size, center_m=float(p[0]),
                slope_deg=float(np.degrees(np.arctan(np.hypot(*p[1:])))),
                rms_m=float(np.sqrt(np.mean((basis @ p - z)**2))))


def run(folder):
    meta = json.loads((folder / 'apollo11-control.json').read_bytes())
    data = json.loads((folder / 'apollo11-points.json').read_bytes())
    raw = (folder / 'apollo11-posts.f32').read_bytes()
    if hashlib.sha256(raw).hexdigest() != meta['crop_sha256']:
        raise ValueError('Terrain checksum mismatch')
    h = np.frombuffer(raw, dtype='<f4').reshape((512, 512))
    lm = next(p for p in data['equipment'] if p['Equipment'] == 'LM descent stage')
    station = next(p for p in data['camera_groups'] if p['ID'] == '5954-5961')
    north, east = np.indices(h.shape, dtype=float)
    for values, start, spacing, name in zip((east, north), meta['northwest_outer_corner_m'],
                                             meta['dx_dy_m'], ('x_m', 'y_m')):
        values[:] = start + (values + .5) * spacing - lm[name]
    tests = []
    for lo, hi in [(6, 12), (8, 16), (10, 20), (12, 24)]:
        synthetic = 12 + .05 * east - .01 * north + 10 * (np.hypot(east, north) < 6)
        assert abs(fit(east, north, synthetic, lo, hi)['center_m'] - 12) < 1e-10
        r = fit(east, north, h, lo, hi)
        r['lm_center_minus_plane_m'] = lm['height_sample_m'] - r['center_m']
        r['station_minus_plane_m'] = station['height_sample_m'] - r['center_m']
        tests.append(r)
    return dict(crop_sha256=meta['crop_sha256'], lm_sample_m=lm['height_sample_m'],
                station_sample_m=station['height_sample_m'], rings=tests,
                interpretation='Local plane sensitivity only. No terrain edits or inferred footpad heights.')


if __name__ == '__main__':
    print(json.dumps(run(Path(sys.argv[1])), indent=2))
