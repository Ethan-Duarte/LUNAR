"""Compare LUNAR report declarations without changing models or scoring accuracy.

Exit 2: differences; 3: unknown required declarations; 1: malformed input or
unsupported explicit schema. Original terrain-source identity remains unknown,
so this version never emits whole-input compatibility success. Fields can MATCH.
Differences take precedence over unknowns. Exact frame strings are compared: an
alias difference is not proof of physical inequivalence. No metrics, coordinates
or epochs are transformed.
"""
from __future__ import annotations
import argparse
from datetime import datetime, timezone
import hashlib
import json
import math
from pathlib import Path
import re

BROWSER = 'lunar-browser-model-assumptions-1'
PYTHON = 'lunar-python-model-assumptions-1'


def obj(value):
    return value if isinstance(value, dict) else {}


def get(value, *keys):
    for key in keys:
        value = obj(value).get(key)
    return value


def text(value):
    return value.strip() if isinstance(value, str) and value.strip() else None


def number(value):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    return value if math.isfinite(value) else None


def positive(value):
    n = number(value)
    return n if n is not None and n > 0 else None


def instant(value):
    """Canonical UTC instants; never guess a timezone for a naive string."""
    if not isinstance(value, str):
        return None
    try:
        dt = datetime.fromisoformat(value.replace('Z', '+00:00'))
        if dt.tzinfo is None:
            return None
        return dt.astimezone(timezone.utc).isoformat(timespec='microseconds')
    except (ValueError, OverflowError):
        return None


def milliseconds(value):
    value = number(value)
    if value is None:
        return None
    try:
        return datetime.fromtimestamp(value / 1000, timezone.utc).isoformat(timespec='microseconds')
    except (ValueError, OverflowError, OSError):
        return None


def hashes(value):
    if not isinstance(value, dict) or not value:
        return None
    if not all(text(k) and isinstance(v, str) and re.fullmatch(r'[a-fA-F0-9]{64}', v)
               for k, v in value.items()):
        return None
    return {k: v.lower() for k, v in sorted(value.items())}


def normalize(payload):
    """Read full worker/Python reports, unwrapped sites or raw known manifests."""
    if not isinstance(payload, dict):
        raise ValueError('Report must be a JSON object')
    if 'report' in payload and not isinstance(payload['report'], dict):
        raise ValueError('Worker report wrapper must contain an object')
    report = obj(payload.get('report')) if 'report' in payload else payload
    site = obj(report.get('site')) if 'site' in report else report
    m = report.get('modelAssumptions', get(site, 'study', 'modelAssumptions'))
    if m is None and report.get('schema') in (BROWSER, PYTHON):
        m = report
    if m is None and 'model-assumptions' in str(report.get('schema', '')):
        raise ValueError('Unsupported raw model-assumption schema')
    if m is not None and not isinstance(m, dict):
        raise ValueError('modelAssumptions must be an object')
    m = obj(m)
    schema = m.get('schema')
    if schema not in (None, BROWSER, PYTHON):
        raise ValueError('Unsupported model-assumption schema: ' + str(schema))
    # Explicit manifest without a schema is not a recognized legacy report.
    if m and schema is None:
        raise ValueError('modelAssumptions schema is missing')
    browser = schema == BROWSER
    e = obj(m.get('ephemeris'))
    grid = obj(report.get('timeGrid')) if browser else obj(m.get('timeGrid'))
    radius = obj(m.get('bodyRadiiKm'))
    units = obj(m.get('units'))
    coordinate = text(m.get('coordinates'))
    if coordinate in (
        'spherical latitude; east-positive longitude; local east/north/up projection',
        'spherical planetocentric latitude; east-positive longitude; azimuth clockwise from north',
    ):
        coordinate = 'spherical-planetocentric; east-positive longitude'
    injected = e.get('source') == 'injected-vector-provider'
    observer = (text(e.get('observer')) if browser else
                None if injected else text(e.get('observerTreatment')))
    step = positive(grid.get('stepMs' if browser else 'nominalStepHours'))
    runtime = obj(report.get('terrainInputIdentity')) if browser else obj(get(site, 'study', 'terrainInputIdentity'))
    runtime_schema = 'lunar-runtime-height-source-1' if browser else 'lunar-python-terrain-stack-1'
    runtime_sha = runtime.get('sha256')
    runtime_id = ({'schema': runtime['schema'], 'sha256': runtime_sha.lower()}
                  if runtime.get('schema') == runtime_schema
                  and runtime.get('status') == 'computed' and isinstance(runtime_sha, str)
                  and re.fullmatch('[a-fA-F0-9]{64}', runtime_sha) else None)
    fields = {
        'units.skyDistance': text(units.get('skyDistance')),
        'units.terrainHeight': text(units.get('terrainHeight')),
        'units.angles': text(units.get('angles')),
        'coordinates': coordinate,
        **{'radiusKm.' + k: positive(radius.get(k)) for k in ('moonReference', 'sun', 'earth')},
        'ephemeris.frame': None if injected else text(e.get('frameFromMetadata' if browser else 'frame')),
        'ephemeris.correction': None if injected else text(e.get('aberrationCorrectionFromMetadata' if browser else 'aberrationCorrection')),
        'ephemeris.frameEvaluationLocus': None if injected else text(e.get('frameEvaluationLocus')),
        'ephemeris.observerTreatment': observer,
        'ephemeris.interpolation': text(e.get('interpolation')),
        'ephemeris.kernelSha256': hashes(e.get('kernelSha256FromMetadata' if browser else 'kernelSha256'))
            if not injected and e.get('kernelHashStatus') in ('provided-unverified', 'input-files-hashed-not-authoritatively-verified') else None,
        'time.startUtc': milliseconds(grid.get('startMs')) if browser else instant(grid.get('startUtc')),
        'time.endUtc': milliseconds(grid.get('endExclusiveMs')) if browser else instant(grid.get('endUtc')),
        'time.stepSeconds': step / 1000 if browser and step else step * 3600 if step else None,
        'time.samplingPolicy': text(grid.get('sampling' if browser else 'endpointPolicy')),
        'terrain.radiusKm': positive(report.get('horizonRadiusKm')) if browser else positive(get(m, 'terrain', 'radiusKm')),
        'terrain.azimuthStepDeg': positive(report.get('azimuthStepDeg')) if browser else positive(get(m, 'terrain', 'azimuthStepDeg')),
        'terrain.identitySha256': None,
        'terrain.runtimeFingerprint': runtime_id,
    }
    # Decoded-runtime identity does not establish original-file provenance.
    # Filenames, tile dimensions and ids are not substitutes for either hash.
    start, end = fields['time.startUtc'], fields['time.endUtc']
    if start is not None and end is not None and start >= end:
        fields['time.startUtc'] = fields['time.endUtc'] = None
    return {'schema': schema or 'legacy-or-unknown', 'fields': fields}


def compare(left, right):
    a, b = normalize(left), normalize(right)
    rows = []
    for name, av in a['fields'].items():
        bv = b['fields'][name]
        state = 'UNKNOWN' if av is None or bv is None else 'MATCH' if av == bv else 'DIFFERENT'
        if name == 'terrain.runtimeFingerprint' and av is not None and bv is not None and av['schema'] != bv['schema']:
            state = 'INCOMPARABLE'
        rows.append({'field': name, 'status': state, 'left': av, 'right': bv})
    different = sum(row['status'] == 'DIFFERENT' for row in rows)
    unknown = sum(row['status'] == 'UNKNOWN' for row in rows)
    incomparable = sum(row['status'] == 'INCOMPARABLE' for row in rows)
    return {
        'schema': 'lunar-assumption-comparison-1',
        'status': 'DIFFERENT_DECLARATIONS' if different else 'INDETERMINATE',
        'leftSchema': a['schema'], 'rightSchema': b['schema'],
        'differentCount': different, 'unknownCount': unknown, 'incomparableCount': incomparable, 'fields': rows,
        'scope': 'global model/input declarations only; no site/facility equivalence, metric comparison, data verification or scientific validation',
        'framePolicy': 'exact declarations; differing aliases may be equivalent but are not resolved here',
        'terrainPolicy': 'runtime fingerprints compare only within the same encoding protocol; browser Float32 and Python Float64 identities are incomparable, not proof of different physical terrain; original-file identity and correctness remain unverified',
        'kernelPolicy': 'hash declarations compared structurally; binaries and official identity not independently verified',
    }


def reject_constant(value):
    raise ValueError('Non-finite JSON constant: ' + value)


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--left', type=Path, required=True)
    p.add_argument('--right', type=Path, required=True)
    p.add_argument('--out', type=Path, required=True)
    a = p.parse_args(argv)
    if a.out.resolve() in (a.left.resolve(), a.right.resolve()):
        p.exit(1, 'Output must not overwrite an input report\n')
    try:
        raw = [f.read_bytes() for f in (a.left, a.right)]
        inputs = [json.loads(blob.decode('utf-8'), parse_constant=reject_constant) for blob in raw]
        report = compare(*inputs)
        report['inputs'] = {side: {'name': path.name, 'sha256': hashlib.sha256(blob).hexdigest()}
                            for side, path, blob in zip(('left', 'right'), (a.left, a.right), raw)}
        a.out.write_text(json.dumps(report, indent=2, allow_nan=False) + '\n', encoding='utf-8')
    except (ValueError, OSError) as exc:
        # Replace a stale successful report with an explicit failure when possible.
        try:
            a.out.write_text(json.dumps({'schema': 'lunar-assumption-comparison-1',
                'status': 'INVALID_INPUT', 'error': str(exc)}, indent=2) + '\n', encoding='utf-8')
        except OSError:
            pass  # Exit 1 and stderr still report that no fresh result is available.
        p.exit(1, str(exc) + '\n')
    print(report['status'] + ': ' + str(report['differentCount']) + ' differences, ' + str(report['unknownCount']) +
          ' unknowns, ' + str(report['incomparableCount']) + ' incomparable protocols')
    return {'DIFFERENT_DECLARATIONS': 2, 'INDETERMINATE': 3}[report['status']]


if __name__ == '__main__':
    raise SystemExit(main())
