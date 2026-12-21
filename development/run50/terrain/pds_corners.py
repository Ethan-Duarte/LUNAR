"""Record 8 x 8 corner control blocks without fetching an entire DEM."""
import argparse
import hashlib
import json
from pathlib import Path
import time
import urllib.request
from struct import unpack_from

BASE = Path(__file__).resolve().parents[3]
PINS = json.loads((BASE / 'tools/lola_tiles/products.json').read_bytes())
SIZE = 46080 * 2
TOTAL = SIZE * 23040


def grab(url, first, last):
    req = urllib.request.Request(url + f'?lunar_bytes={first}-{last}',
                                 headers={'Range': f'bytes={first}-{last}',
                                          'Accept-Encoding': 'identity'})
    with urllib.request.urlopen(req, timeout=60) as r:
        if (r.status != 206 or r.headers.get('Content-Range') != f'bytes {first}-{last}/{TOTAL}'):
            raise ValueError('Expected untransformed partial content')
        result = r.read(last - first + 2)
    if len(result) != last - first + 1:
        raise ValueError('Invalid response length')
    return result


def main(path):
    out = {}
    for p in PINS:
        data = {}
        for pos, off in [('top', 0), ('bottom', TOTAL - 8*SIZE)]:
            raw = grab(p['image_url'], off, off + 8*SIZE - 1)
            piece = dict(first=off, last=off + len(raw)-1, sha256=hashlib.sha256(raw).hexdigest())
            for name, col in [('left', 0), ('right', SIZE-16)]:
                piece[name] = [list(unpack_from('<8h', raw, j*SIZE + col)) for j in range(8)]
            data[pos] = piece
            print(p['id'], pos, piece['sha256'][:14], flush=True)
            time.sleep(.7)
        out[p['id']] = data
    if path.is_file():
        if json.loads(path.read_bytes()) != out:
            raise ValueError('Controls differ')
        print('Archive controls identical')
    else:
        path.write_text(json.dumps(out, indent=1) + '\n', encoding='utf8')


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('file', type=Path)
    main(ap.parse_args().file)
