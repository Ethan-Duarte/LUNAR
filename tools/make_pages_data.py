"""Reproduce GitHub's two display levels and independent native LDEM_64 inputs.
Run only when rebuilding the checked-in Pages data. No network or publishing.
"""
import argparse
import hashlib
import json
import struct
import subprocess
import sys
import zlib
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from public_setup import images, sha
from lola_tiles.public_pack import pack_dn, unpack_dn

ROOT = Path(__file__).resolve().parents[1]
NATIVE = 'ldem64-v1'
DISPLAY = 'display64-v1'


def slab(data, y, x, width=512):
    rows = np.clip(np.arange(-1, width+1) + y*width, 0, len(data)-1)
    cols = (np.arange(-1, width+1) + x*width) % data.shape[1]
    return data[np.ix_(rows, cols)]


def bounds(data, key):
    # 10 degrees per file. Include both neighbours of every interpolated
    # sample in each 1/16-degree bin, including the east/west wrap.
    buf = slab(data, *divmod(key, 36), width=640)
    windows = np.lib.stride_tricks.sliding_window_view(buf, (6, 6))[::4, ::4]
    return np.stack((windows.min((2, 3)), windows.max((2, 3)))).astype('<i2').tobytes()


def write(path, raw):
    compressed = zlib.compress(raw, 4)
    if zlib.decompress(compressed) != raw:
        raise ValueError('Incorrect compression')
    path.write_bytes(compressed)
    return hashlib.sha256(raw).digest()


def pack(grid):
    coded = pack_dn(grid)
    if not np.array_equal(unpack_dn(coded), grid):
        raise ValueError('Incorrect encoding')
    return coded


def build(data, directory):
    native = directory / NATIVE
    display = directory / DISPLAY
    for sub in (native/'g', native/'b', display):
        sub.mkdir(parents=True)
    # 8 degree regions with one guard cell. The last row ends at 90 S.
    def region(k):
        return write(native/'g'/f'{k}.bin', pack(slab(data, *divmod(k, 45))))

    def box(k):
        return write(native/'b'/f'{k}.bin', bounds(data, k))

    index = bytearray(struct.pack('<dd', data[0].mean(), data[-1].mean()))
    with ThreadPoolExecutor(4) as pool:
        for f, count in ((region, 45*23), (box, 36*18)):
            index.extend(b''.join(pool.map(f, range(count))))
    (native/'index.bin').write_bytes(index)
    # Share the full native blocks at 64. At 32 use only display-only
    # 2 x 2 box averages, rounded to the nearest half metre (ties to even).
    dem = np.empty((5760, 11520), dtype='<i2')
    for y in range(0, 5760, 64):
        s = data[2*y:2*(y+64)].reshape(64, 2, 11520, 2)
        dem[y:y+64] = np.rint(s.mean((1, 3)))
    bands, hashes = [], []
    for ppd in (64, 32):
        span = 256//ppd
        for top in range(0, 90, span):
            cols = (180+span-1)//span
            bands.append(dict(ppd=ppd, top=top, bottom=min(90, top+span), stride=1,
                              count=cols, start=-1 if ppd==64 else len(hashes)))
            if ppd==32:
                for x in range(0, cols, 4):
                    group = b''.join(pack(slab(dem, top//span, j)) for j in range(x, min(x+4, cols)))
                    hashes.append(write(display/f'{len(hashes)}.bin', group).hex())
    catalogue = dict(source=sha(index), version=DISPLAY, bands=bands, hashes=hashes)
    wire = (json.dumps(catalogue, separators=(',', ':'))+'\n').encode()
    (display/'index.json').write_bytes(wire)
    return dict(native=sha(index), display=dict(sha256=sha(wire), bytes=len(wire)))


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('raw', type=Path, help='parent of 64ppd from fetch_lola.py')
    p.add_argument('viewer', type=Path, help='Run 57 viewer folder containing wac-v1')
    p.add_argument('dest', type=Path, help='new, unused staging directory')
    a = p.parse_args()
    subprocess.run([sys.executable, '-B', str(ROOT/'development/run46/terrain/fetch_lola.py'),
                    '--out', str(a.raw), '--ppd', '64', '--verify-only'], check=True)
    images(a.viewer)
    a.dest.mkdir()
    grid = np.memmap(a.raw/'64ppd/LDEM_64.IMG', dtype='<i2', mode='r', shape=(11520,23040))
    pin = build(grid, a.dest)
    print(json.dumps(pin))
    import shutil
    wac = a.dest/'wac-v1'
    wac.mkdir()
    for name in ['index.json']+[f'{i}.webp' for i in range(1200)]:
        shutil.copyfile(a.viewer/'wac-v1'/name, wac/name)
    images(a.dest)
