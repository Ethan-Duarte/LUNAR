"""Build only the public display pyramid. Read the verified native pack, never alter it."""
from pathlib import Path
import hashlib
import json
import math
import shutil
from functools import lru_cache
import zlib
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from . import public_pack as native

VERSION = "display-v1"
PIN = Path(__file__).with_name("display_pin.json")
PITCH = (256, 128, 64, 32)
SIDE = 514
SIZE = 2 * SIDE**2
GROUP = 4


def bands():
    # x stride reduces oversampling where meridians converge. Latitude is unchanged.
    # One native region spans 2 degrees. Group power-of-two groups of regions.
    index = 0
    for ppd in PITCH:
        ratio = 256 // ppd
        for top in range(0, 90, ratio):
            bottom = min(90, top+ratio)
            degrees = min(90, 2*min(bottom, 90-top))
            stride = next(n for n in (16, 8, 4, 2, 1)
                          if n*math.sin(math.radians(degrees)) <= 1.11)
            if ppd == 256 and stride == 1:
                continue  # already present in the original g/ directory
            count = math.ceil(180 / (ratio*stride))
            yield dict(ppd=ppd, top=top, bottom=bottom, stride=stride,
                       count=count, start=index)
            index += (count+GROUP-1)//GROUP


BANDS = list(bands())
FILES = {f"{b['start']+i}.bin": min(GROUP, b['count']-i*GROUP)
         for b in BANDS for i in range((b['count']+GROUP-1)//GROUP)}


@lru_cache(maxsize=1)
def expected_paths():
    return set(FILES) | {"index.json"}


def digest(b):
    return hashlib.sha256(b).hexdigest()


def decode(path, size, sha):
    if path.is_symlink() or path.stat().st_size > size+8192:
        raise ValueError(f"Unexpected display file {path}")
    stream = zlib.decompressobj()
    data = stream.decompress(path.read_bytes(), size+1)
    if not stream.eof or stream.unused_data or len(data) != size or digest(data) != sha:
        raise ValueError(f"Invalid display block {path}")
    return data


def manifest(directory):
    p = directory/"index.json"
    if p.is_symlink() or p.stat().st_size > 500000:
        raise ValueError("Unexpected display index")
    raw = p.read_bytes()
    if digest(raw) != json.loads(PIN.read_bytes())["sha256"]:
        raise ValueError("Display index does not match this viewer")
    index = json.loads(raw)
    if index["bands"] != BANDS or len(index["hashes"]) != len(FILES):
        raise ValueError("Wrong display levels")
    return index


def verify(directory, full=True):
    index = manifest(directory)
    if full:
        def check(name):
            decode(directory/name, FILES[name]*SIZE, index["hashes"][int(name[:-4])])
        with ThreadPoolExecutor(4) as pool:
            for _ in pool.map(check, FILES):
                pass


def means(raw, ratio, stride):
    """Area in raster cells. Ties round to even. Inputs and outputs use 0.5 m DN."""
    span = ratio*stride
    values = raw.reshape(512//ratio, ratio, -1, span)
    total = values.sum(axis=(1,3), dtype=np.int32)
    return np.rint(total/(ratio*span)).astype('<i2')


def pages(data, start, count):
    # Duplicate first/last latitude samples. GPU/CPU explicitly interpolate
    # across row seams so that varying longitudinal strides cannot form steps.
    row = np.minimum(data.shape[0]-1, np.maximum(0, np.arange(-1,513)))
    for x in range(start, start+count):
        col = (512*x + np.arange(-1,513)) % data.shape[1]
        yield native.pack_dn(data[np.ix_(row,col)])


def build(root, threads=3):
    """One sequential sweep of 16,200 native blocks. Peak working set is bounded by latitude strips."""
    data, out = root/native.VERSION, root/VERSION
    if out.is_symlink() or data.is_symlink():
        raise ValueError("Refusing linked terrain directories")
    out.mkdir(exist_ok=True)
    if any(p.is_symlink() or p.name not in expected_paths() for p in out.iterdir()):
        raise ValueError("Unexpected file in display folder. Use a separate clean location.")
    index = (data/'index.bin').read_bytes()
    origin = digest(index)
    if origin != json.loads(native.PIN.read_bytes())['sha256']:
        raise ValueError("Wrong source terrain index")
    try:
        verify(out)
        print("Verified existing display pyramid.")
        return
    except (OSError, ValueError, zlib.error):
        pass
    if shutil.disk_usage(out).free + sum(p.stat().st_size for p in out.iterdir()) < 1_900_000_000:
        raise ValueError("Allow 2 GB free to generate the display levels.")
    print("Building display pyramid from local LOLA. Raw data and source terrain are read-only.", flush=True)
    hashes = [""]*len(FILES)
    strips = {k:[] for k in PITCH}
    raw = np.empty((512, 180*512),dtype="<i2")

    def read(k):
        buff = decode(data/'g'/f'{k}.bin', SIZE, index[16+32*k:48+32*k].hex())
        raw[:,(k%180)*512:(k%180+1)*512] = native.unpack_dn(buff)[1:-1,1:-1]

    def write(args):
        band, i, strip = args
        k = band["start"]+i
        p = out/f"{k}.bin"
        unpacked = b"".join(pages(strip,i*GROUP,FILES[p.name]))
        hashes[k] = digest(unpacked)
        if p.exists():
            try:
                decode(p,len(unpacked),hashes[k])
                return
            except (OSError, ValueError, zlib.error):
                pass
        wire = zlib.compress(unpacked,1)
        if zlib.decompress(wire) != unpacked:
            raise ValueError("Compression failed")
        p.write_bytes(wire)

    with ThreadPoolExecutor(threads) as pool:
        for j in range(90):
            list(pool.map(read, range(j*180,(j+1)*180)))
            for b in BANDS:
                if not (b["top"]<=j<b["bottom"]):
                    continue
                ppd = b['ppd']
                strips[ppd].append(means(raw,256//ppd,b['stride']))
                if j+1==b["bottom"]:
                    strip = np.concatenate(strips[ppd])
                    strips[ppd].clear()
                    list(pool.map(write, [(b,i,strip) for i in range((b["count"]+GROUP-1)//GROUP)]))
                    del strip
            if (j+1)%5==0:
                print(f"Display terrain {j+1}/90 bands",flush=True)
    if any(not h for h in hashes):
        raise ValueError("Missing display pages")
    meta = dict(version=VERSION,source=origin,bands=BANDS,hashes=hashes)
    content = json.dumps(meta,sort_keys=True,separators=(',',':')).encode()
    sha = digest(content)
    if sha!=json.loads(PIN.read_bytes())['sha256']:
        raise ValueError("Display index mismatch. Keep original pack and check the installer.")
    (out/'index.json').write_bytes(content)
    print(len(FILES)+1,"display files, SHA-256",sha,flush=True)
    return sha
