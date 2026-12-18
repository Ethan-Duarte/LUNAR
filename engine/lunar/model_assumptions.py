"""Report executed model choices without claiming external scientific validation."""
from __future__ import annotations
import hashlib
from pathlib import Path
from .geometry import KERNELS, MOON_RADIUS_KM


def ephemeris_assumptions(kernel_dir=None, *, frame=None, correction=None, locus=None):
    if kernel_dir is None:
        return {
            'source': 'injected-vector-provider', 'frame': None,
            'aberrationCorrection': None, 'frameEvaluationLocus': None,
            'observerTreatment': 'caller-supplied Moon-centred positions; surface observer subtracted; provider corrections unknown',
            'kernelSha256': None, 'kernelHashStatus': 'not-provided',
            'independentValidation': 'NOT PERFORMED',
        }
    hashes = {}
    for name in KERNELS:
        digest = hashlib.sha256()
        with (Path(kernel_dir) / name).open('rb') as stream:
            for chunk in iter(lambda: stream.read(1024 * 1024), b''):
                digest.update(chunk)
        hashes[name] = digest.hexdigest()
    return {
        'source': 'site-specific-SPICE-spkcpo', 'frame': frame,
        'aberrationCorrection': correction, 'frameEvaluationLocus': locus,
        'observerTreatment': 'SPICE corrections at fixed surface observer; translated for internal Moon-centred interface then subtracted once',
        'kernelSha256': hashes, 'kernelHashStatus': 'input-files-hashed-not-authoritatively-verified',
        'interpolation': 'none; SPICE evaluated at each requested or event-refinement epoch',
        'independentValidation': 'NOT PERFORMED',
    }


def model_assumptions(request, series, ephemeris, *, sun_radius_km, earth_radius_km):
    from copy import deepcopy
    return {
        'schema': 'lunar-python-model-assumptions-1',
        'units': {'skyDistance': 'km', 'terrainHeight': 'm', 'angles': 'degrees',
                  'time': 'UTC ISO timestamps; SPICE ET seconds past J2000 TDB on SPICE path'},
        'coordinates': 'spherical planetocentric latitude; east-positive longitude; azimuth clockwise from north',
        'bodyRadiiKm': {'moonReference': MOON_RADIUS_KM, 'sun': sun_radius_km, 'earth': earth_radius_km},
        'ephemeris': deepcopy(ephemeris),
        'timeGrid': {'startUtc': series['start_utc'], 'endUtc': series['end_utc'],
                     'sampleCount': series['sample_count'], 'nominalStepHours': request.step_hours,
                     'endpointPolicy': 'exact end appended; final output interval may be shorter',
                     'eventScanMinutes': request.event_scan_minutes, 'refineMinutes': request.refine_minutes},
        'terrain': {'identitySha256': None, 'identityStatus': 'not-hashed-by-this-manifest; see terrain source/layer declarations',
                    'radiusKm': request.terrain_radius_km, 'observerHeightM': request.observer_height_m,
                    'azimuthStepDeg': request.az_step_deg, 'firstRangeSampleM': request.dist_step_m,
                    'sampling': 'adaptive-distance rays; source layers reported separately' if request.precision_sampling else 'fixed-distance rays; source layers reported separately'},
        'apparentDiscs': 'spherical uniform-brightness; asin(bodyRadius / distance), ratio clipped below 1',
        'earthAccess': 'Earth-centre clearance against local horizon and requested mask; not a radio link budget',
        'eclipse': 'analytic small-angle circle overlap multiplied by terrain-visible Sun fraction; no refracted sunlight',
        'scope': 'configuration-specific screening; not mission certification',
    }
