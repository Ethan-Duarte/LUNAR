"""Compare freshly generated and shipped hourly tables on every overlapping record."""
import argparse
import hashlib
import json
from datetime import datetime
from pathlib import Path
import numpy as np


def load(folder):
    meta = json.loads((folder/'ephem.json').read_text())
    raw = np.fromfile(folder/'ephem.bin', dtype='<f4').reshape(meta['count'], 8)
    epoch = datetime.fromisoformat(meta['t0_utc'].replace('Z', '+00:00'))
    return meta, raw, epoch


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('regenerated', type=Path)
    parser.add_argument('--out', required=True, type=Path)
    args = parser.parse_args()
    root = Path('frontend/public/data/ephem')
    new_meta, new, new_t0 = load(args.regenerated)
    old_meta, old, old_t0 = load(root)
    for key in ('kernel_sha256', 'frame', 'abcorr', 'record', 'step_s'):
        if new_meta[key] != old_meta[key]:
            raise ValueError(f'Tables differ in {key}')
    offset, remainder = divmod((old_t0-new_t0).total_seconds(),new_meta['step_s'])
    if remainder or offset < 0 or offset + len(old) > len(new):
        raise ValueError('Shipped grid falls outside regenerated table')
    overlap = new[int(offset):int(offset)+len(old)]
    hashes = [hashlib.sha256(arr.tobytes()).hexdigest() for arr in (old,overlap)]
    result = dict(recordsCompared=len(old), start=old_meta['t0_utc'], stepS=old_meta['step_s'],
                  sourceSha256=old_meta['kernel_sha256'], shippedTableSha256=hashes[0], overlapSha256=hashes[1],
                  byteIdentical=hashes[0]==hashes[1], maxChannelDelta=np.abs(overlap-old).max(axis=0).tolist(),
                  scope='Independent download and repeat execution of the same model; tests reproducibility of the shipped records.')
    args.out.write_text(json.dumps(result,indent=2)+'\n')
    print(result['byteIdentical'],hashes)
    return 0 if result['byteIdentical'] else 2


if __name__ == '__main__':
    raise SystemExit(main())
