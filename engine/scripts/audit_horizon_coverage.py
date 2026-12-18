"""Report discrete horizon sampling coverage for one local lunar DEM as JSON."""
from __future__ import annotations

import argparse
from contextlib import ExitStack, nullcontext
import json
from pathlib import Path
import sys

import numpy as np
import rasterio
from rasterio.errors import RasterioError
from pyproj.exceptions import ProjError

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from lunar.geometry import MOON_RADIUS_KM
from lunar.mission_analysis import Request
from lunar.precision import RasterWindow, adaptive_distances
from lunar.terrain import compute_horizon, load_dem_sampler


def audit(dem: Path, lat: float, lon: float, radius_km: float,
          az_step_deg: float, dist_step_m: float, sampling: str) -> dict:
    Request(lat, lon, terrain_radius_km=radius_km,
            az_step_deg=az_step_deg, dist_step_m=dist_step_m).validate()
    if not dem.is_file():
        raise ValueError(f'Expected a local DEM file: {dem}')

    with rasterio.open(dem) as dataset:
        if dataset.crs is None or dataset.count < 1:
            raise ValueError('DEM requires a CRS and elevation band 1')
        source = {
            'filename': dem.name,
            'band': 1,
            'crs_wkt': dataset.crs.to_wkt(),
            'transform': list(dataset.transform)[:6],
            'width': dataset.width,
            'height': dataset.height,
            'sample_dtype': dataset.dtypes[0],
            'scale': dataset.scales[0],
            'offset': dataset.offsets[0],
            'mask_flags': [flag.name for flag in dataset.mask_flag_enums[0]],
            'elevation_units_assumed': 'metres after band calibration',
        }

    adaptive = sampling in {'adaptive', 'compare'}
    if adaptive:
        context = nullcontext(RasterWindow(dem, lat, lon, radius_km))
    else:
        context = load_dem_sampler(dem)
    distances = adaptive_distances(radius_km, dist_step_m) if adaptive else None
    with ExitStack() as stack:
        sample = stack.enter_context(context)
        ray_sampler = sample
        elevation = float(sample(np.array([lon]), np.array([lat]))[0])
        comparison_rays = []
        if sampling == 'compare':
            nearest = stack.enter_context(load_dem_sampler(dem))
            nearest_elevation = float(nearest(np.array([lon]), np.array([lat]))[0])

            def compare(lons, lats):
                bilinear_values = sample(lons, lats)
                nearest_values = nearest(lons, lats)
                bilinear_valid = np.isfinite(bilinear_values)
                nearest_valid = np.isfinite(nearest_values)
                shared = bilinear_valid & nearest_valid
                comparison_rays.append({
                    'both_valid_count': int(shared.sum()),
                    'both_missing_count': int((~(bilinear_valid | nearest_valid)).sum()),
                    'nearest_only_indices': np.flatnonzero(nearest_valid & ~bilinear_valid).tolist(),
                    'bilinear_only_indices': np.flatnonzero(bilinear_valid & ~nearest_valid).tolist(),
                    'max_abs_height_difference_m': (
                        float(np.max(np.abs(bilinear_values[shared] - nearest_values[shared])))
                        if shared.any() else None
                    ),
                })
                return bilinear_values

            ray_sampler = compare
        horizon = compute_horizon(lat, lon, ray_sampler, radius_km=radius_km,
                                  step_m=dist_step_m, az_step_deg=az_step_deg,
                                  distances_km=distances, coverage_only=True)
    report = {
        'schema': 'lunar-dem-coverage-audit-1',
        'dem': source,
        'site': {
            'latitude_deg': lat,
            'longitude_deg_east': lon,
            'elevation_m': elevation if np.isfinite(elevation) else None,
        },
        'sampling': {
            'mode': sampling,
            'radius_km': radius_km,
            'azimuth_step_deg': az_step_deg,
            'nominal_range_step_m': dist_step_m,
            'reference_sphere_radius_km': MOON_RADIUS_KM,
        },
        'sampling_coverage': horizon.sampling_coverage,
        'scope': 'Single supplied DEM. Coverage of sampled points only. Verify input lunar frame and units separately.',
    }

    if sampling == 'compare':
        rays = horizon.sampling_coverage['rays']
        for ray, comparison in zip(rays, comparison_rays, strict=True):
            comparison['azimuth_deg'] = ray['azimuth_deg']
        report['sampler_comparison'] = {
            'scope': 'Same coordinates on the adaptive distance grid. Primary coverage and site elevation use bilinear sampling.',
            'nearest_site_elevation_m': nearest_elevation if np.isfinite(nearest_elevation) else None,
            'nearest_only_count': sum(len(ray['nearest_only_indices']) for ray in comparison_rays),
            'bilinear_only_count': sum(len(ray['bilinear_only_indices']) for ray in comparison_rays),
            'both_valid_count': sum(ray['both_valid_count'] for ray in comparison_rays),
            'both_missing_count': sum(ray['both_missing_count'] for ray in comparison_rays),
            'rays': comparison_rays,
        }
    return report


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--dem', type=Path, required=True, help='Local georeferenced lunar elevation raster')
    parser.add_argument('--lat', type=float, required=True, help='Planetocentric latitude in degrees')
    parser.add_argument('--lon', type=float, required=True, help='East longitude in degrees')
    parser.add_argument('--terrain-radius-km', type=float, default=35.)
    parser.add_argument('--az-step-deg', type=float, default=5.)
    parser.add_argument('--dist-step-m', type=float, default=200.)
    parser.add_argument('--sampling', choices=['adaptive', 'nearest', 'compare'], default='adaptive',
                        help='Bilinear on an adaptive grid, nearest on a uniform grid, or both on the same adaptive grid')
    args = vars(parser.parse_args(argv))
    args['radius_km'] = args.pop('terrain_radius_km')
    try:
        report = json.dumps(audit(**args), allow_nan=False, indent=2)
    except (ValueError, OSError, RasterioError, ProjError) as error:
        parser.exit(1, f'Coverage audit failed: {error}\n')
    print(report)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
