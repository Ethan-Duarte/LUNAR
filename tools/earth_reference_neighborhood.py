"""Measure local variation in the original 60 m Earth map at the fixed test sites.

Offsets are always applied to reference pixels, with unchanged model predictions.
The diagnostic never selects a replacement pixel or writes an acceptance report.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
from statistics import median
import struct

from check_earth_holdout import ROOT, check, metrics

REFERENCE_SHA = '0958313069d6039b2474c875ff662f28dbcba2bd853d9ea458aa807b7948c11f'
SIDE = 5058
OFFSETS = [(dr, dc) for dr in (-1, 0, 1) for dc in (-1, 0, 1)]


def window(raw, row, col):
    if not (0 < row < SIDE - 1 and 0 < col < SIDE - 1):
        raise ValueError('Neighborhood crosses the reference image boundary')
    values = [struct.unpack_from('<h', raw, 2*((row+dr)*SIDE + col+dc))[0] for dr, dc in OFFSETS]
    if any(v < 0 or v > 25000 for v in values):
        raise ValueError('Neighborhood contains an invalid reference DN')
    return [v * .00004 for v in values]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('img', type=Path)
    parser.add_argument('--report', type=Path, default=ROOT/'qa/earth_holdout_cross_engine.json')
    parser.add_argument('--out', required=True, type=Path)
    args = parser.parse_args()
    raw = args.img.read_bytes()
    if hashlib.sha256(raw).hexdigest() != REFERENCE_SHA or len(raw) != SIDE*SIDE*2:
        raise ValueError('This diagnosis requires the unmodified 2016 south-pole Earth IMG')
    points = json.loads((ROOT/'engine/reports/validation_v091/maps.json').read_text())['points']
    report = json.loads(args.report.read_text())
    acceptance = check(report, points, (ROOT/'qa/holdout_ephem.bin').read_bytes())
    prediction = next(e for e in report['results'] if e['engine'] == 'LUNAR-V1-native-global')
    by_id = {r['index']:r['predicted'] for r in prediction['rows']}
    rows = []
    errors = [[] for _ in OFFSETS]
    for point in points:
        values = window(raw, *point['pixel'])
        if abs(values[4] - point['reference_earth']) > 1e-12:
            raise ValueError(f"Center does not match stored reference at {point['index']}")
        model = by_id[point['index']]
        for group, value in zip(errors, values):
            group.append(model - value)
        rows.append(dict(index=point['index'], pixelRowCol=point['pixel'], predictionPct=100*model,
                         referencePctRowMajor=[100*v for v in values],
                         spanPp=100*(max(values)-min(values)),
                         predictionOutsideRangePp=100*max(0,min(values)-model,model-max(values))))
    uniform = []
    for (dr, dc), group in zip(OFFSETS, errors):
        comparison = metrics(group)
        uniform.append(dict(dRow=dr, dCol=dc, rmsPp=100*comparison['rms'], biasPp=100*comparison['bias']))
    result = dict(product='AVGVISIB_85S_060M_201608_EARTH', rawSha256=REFERENCE_SHA,
                  predictionReportSha256=hashlib.sha256(args.report.read_bytes()).hexdigest(),
                  centerAgreementGate=acceptance['status'], checkedCenters=len(rows),
                  pixelM=60, maxDiagonalOffsetM=math.sqrt(2)*60,
                  medianReferenceSpanPp=median(row['spanPp'] for row in rows),
                  uniformOffsets=uniform,
                  rows=rows,
                  scope='Fixed 3x3 map neighborhoods. Map variability is neither a location uncertainty distribution nor evidence of a real shift.')
    args.out.write_text(json.dumps(result, indent=2, allow_nan=False)+'\n')


if __name__ == '__main__':
    main()
