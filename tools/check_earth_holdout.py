"""Check the frozen browser Earth-map agreement contract, using stdlib only.

Exit 0: declared RMS/bias criteria pass; 2: completed comparison fails criteria;
1: invalid/incomplete input. This does not calculate new skies or certify accuracy.
"""
from __future__ import annotations
import argparse
import hashlib
import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
POINTS_SHA256 = 'ba1cf14bb23ceef91efd558ee563526fdd80cb9248419929cb610768e4b32593'
EPHEM_SHA256 = '912daf0dca875cd0859209aeb897fa2f1b07a2af5886bc1480d8778c839839e0'
ENGINES = {'supplied-reference-browser', 'LUNAR-V1-native-global'}
LIMITS = {'rms': .03, 'absolute_bias': .01}


def digest(data):
    return hashlib.sha256(data).hexdigest()


def number(value):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise ValueError('All comparison numbers must be finite numeric values')
    return float(value)


def metrics(errors):
    if not errors:
        raise ValueError('Empty comparison')
    return {'rms': math.sqrt(math.fsum(e*e for e in errors)/len(errors)),
            'bias': math.fsum(errors)/len(errors)}


def check(report, points, ephem_bytes):
    if not isinstance(report, dict):
        raise ValueError('Comparison report must be a JSON object')
    fixed = [{k: p[k] for k in ('index', 'pixel', 'lat', 'lon', 'reference_earth')} for p in points]
    point_hash = digest(json.dumps(fixed, sort_keys=True, separators=(',', ':'), allow_nan=False).encode())
    if len(points) != 185 or point_hash != POINTS_SHA256:
        raise ValueError('Fixed 185-point reference contract changed')
    if digest(ephem_bytes) != EPHEM_SHA256:
        raise ValueError('Archived ephemeris bytes changed; not the fixed holdout')
    expected = {'epoch_start': '2024-01-01', 'hours': 163048, 'observer_m': 2,
                'azimuth_spacing_deg': .5, 'radius_km': 300,
                'criterion': 'any visible portion of Earth; hourly end excluded'}
    for key, value in expected.items():
        if report.get(key) != value:
            raise ValueError('Study contract mismatch: '+key)
    if report.get('limits') != LIMITS:
        raise ValueError('Acceptance limits changed')
    groups = report.get('results', [])
    if not isinstance(groups, list) or len(groups) != 2 or any(not isinstance(g, dict) for g in groups) or {g.get('engine') for g in groups} != ENGINES:
        raise ValueError('Both fixed terrain representations are required')
    by_id = {p['index']: p for p in points}
    results = []
    for group in groups:
        rows = group.get('rows', [])
        if not isinstance(rows, list) or any(not isinstance(r, dict) for r in rows):
            raise ValueError('Comparison rows must be a list of objects')
        ids = [r.get('index') for r in rows]
        if len(rows) != 185 or any(type(i) is not int for i in ids) or len(set(ids)) != 185 or set(ids) != set(by_id):
            raise ValueError('Missing, duplicate or substituted acceptance points')
        errors = []
        for row in rows:
            p = by_id[row['index']]
            for key in ('lat', 'lon'):
                if number(row[key]) != p[key]:
                    raise ValueError('Acceptance coordinate changed')
            if number(row['reference']) != p['reference_earth']:
                raise ValueError('Reference visibility changed')
            predicted = number(row['predicted'])
            if not 0 <= predicted <= 1:
                raise ValueError('Predicted visibility must be a fraction in [0,1]')
            error = predicted - p['reference_earth']
            if abs(number(row['error'])-error) > 1e-12:
                raise ValueError('Reported residual disagrees with predicted minus reference')
            errors.append(error)
        stats = metrics(errors)
        for key in ('rms', 'bias'):
            if abs(number(group[key])-stats[key]) > 1e-12:
                raise ValueError('Reported aggregate disagrees with full point set')
        passed = stats['rms'] <= LIMITS['rms'] and abs(stats['bias']) <= LIMITS['absolute_bias']
        total_sq = math.fsum(e*e for e in errors)
        ranked = sorted(zip(rows, errors), key=lambda pair: abs(pair[1]), reverse=True)
        results.append({'engine': group['engine'], 'points': len(rows),
                        **stats, 'status': 'PASS' if passed else 'FAIL',
                        'largest_errors': [{'index': r['index'], 'error_pp': e*100,
                            'squared_error_share': e*e/total_sq if total_sq else 0.}
                            for r, e in ranked[:5]]})
    return {'schema': 'lunar-earth-holdout-check-1',
            'status': 'PASS' if all(r['status']=='PASS' for r in results) else 'FAIL',
            'execution': 'complete comparison report checked; skies not recalculated by this command',
            'limits': LIMITS, 'results': results,
            'fixed_points_sha256': point_hash, 'ephemeris_sha256': digest(ephem_bytes),
            'scientific_limit': 'Reference simulation epoch and observer height remain unresolved. Agreement check, not mission validation.'}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--report', type=Path, default=ROOT/'qa/earth_holdout_cross_engine.json')
    parser.add_argument('--out', type=Path)
    args = parser.parse_args(argv)
    try:
        raw = args.report.read_bytes()
        points = json.loads((ROOT/'engine/reports/validation_v091/maps.json').read_text())['points']
        result = check(json.loads(raw), points, (ROOT/'qa/holdout_ephem.bin').read_bytes())
        result['input_report_sha256'] = digest(raw)
        code = 0 if result['status']=='PASS' else 2
    except (ValueError, KeyError, TypeError, OSError) as exc:
        result = {'schema': 'lunar-earth-holdout-check-1', 'status': 'INVALID', 'error': str(exc)}
        code = 1
    text = json.dumps(result, indent=2, allow_nan=False)+'\n'
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(text)
    print(text, end='')
    return code


if __name__ == '__main__':
    raise SystemExit(main())
