"""Independent stdlib audit of LUNAR's eight-channel little-endian Float32 table.
Structural/numerical evidence only, not frame, kernel or ephemeris accuracy validation.
"""
import argparse
import hashlib
import json
import math
from pathlib import Path
import struct

CHANNELS = ['sun_x', 'sun_y', 'sun_z', 'sun_dist_km', 'earth_x', 'earth_y', 'earth_z', 'earth_dist_km']

def minimum_segment_norm(a, b):
    """Minimise ||a + f*(b-a)|| on 0<=f<=1 using its quadratic stationary point."""
    delta = [y-x for x, y in zip(a, b)]
    denominator = sum(x*x for x in delta)
    fraction = max(0., min(1., -sum(x*d for x, d in zip(a, delta))/denominator)) if denominator else 0.
    return math.hypot(*(x+fraction*d for x, d in zip(a, delta))), fraction

def audit(metadata_path, binary_path):
    metadata_bytes = Path(metadata_path).read_bytes()
    meta = json.loads(metadata_bytes)
    data = Path(binary_path).read_bytes()
    if meta.get('record') != CHANNELS or not isinstance(meta.get('count'), int) or len(data) != meta['count']*32:
        raise ValueError('Record declarations or byte length do not match the eight-channel contract')
    bodies = {name: {'minDirectionNorm': math.inf, 'maxDirectionNorm': 0., 'maxAbsUnitNormResidual': 0.,
                     'minDistanceKm': math.inf, 'maxDistanceKm': 0., 'minLinearSegmentNorm': math.inf,
                     'minimumSegmentStartRecord': None, 'minimumSegmentFraction': None} for name in ['Sun','Earth']}
    previous = None
    for i, row in enumerate(struct.iter_unpack('<8f', data)):
        for channel, value in zip(CHANNELS, row):
            if not math.isfinite(value): raise ValueError(f'Record {i}, {channel}: nonfinite')
        for name, offset in [('Sun',0),('Earth',4)]:
            direction, distance = row[offset:offset+3], row[offset+3]
            norm = math.hypot(*direction)
            if norm == 0 or distance <= 0: raise ValueError(f'Record {i}, {name}: zero direction or nonpositive distance')
            b = bodies[name]
            b['minDirectionNorm'] = min(b['minDirectionNorm'],norm)
            b['maxDirectionNorm'] = max(b['maxDirectionNorm'],norm)
            b['maxAbsUnitNormResidual'] = max(b['maxAbsUnitNormResidual'],abs(norm-1))
            b['minDistanceKm'] = min(b['minDistanceKm'],distance)
            b['maxDistanceKm'] = max(b['maxDistanceKm'],distance)
            if previous is not None:
                minimum, fraction = minimum_segment_norm(previous[offset:offset+3],direction)
                if minimum < b['minLinearSegmentNorm']:
                    b.update(minLinearSegmentNorm=minimum,minimumSegmentStartRecord=i-1,minimumSegmentFraction=fraction)
        previous = row
    return {'schema':'lunar-ephemeris-record-audit-1','structuralStatus':'PASS','recordCount':meta['count'],
            'scalarCount':meta['count']*8,'binarySha256':hashlib.sha256(data).hexdigest(),
            'metadataSha256':hashlib.sha256(metadata_bytes).hexdigest(),'bodies':bodies,
            'scope':'All stored records and analytic quadratic minimum on each adjacent direction segment, using decoded Float32 inputs in Python float arithmetic',
            'limits':['No original SPICE kernel, frame, aberration or pointing accuracy validation',
                      'Norm residuals are measurements, not a new acceptance tolerance',
                      'Positive segment norms apply only to these bytes; runtime admission checks recorded samples only']}

if __name__ == '__main__':
    root = Path(__file__).resolve().parents[1]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--metadata',type=Path,default=root/'frontend/public/data/ephem/ephem.json')
    parser.add_argument('--binary',type=Path,default=root/'frontend/public/data/ephem/ephem.bin')
    parser.add_argument('--output',type=Path)
    args = parser.parse_args()
    report = json.dumps(audit(args.metadata,args.binary),indent=2,allow_nan=False)+'\n'
    if args.output: args.output.parent.mkdir(parents=True,exist_ok=True);args.output.write_text(report)
    else: print(report,end='')
