"""Build a public, immutable LDEM_256 pack. Only terrain goes in this folder."""
from pathlib import Path
import argparse
import concurrent.futures as futures
import hashlib
import json
import struct
import shutil
import zlib
import numpy as np

if __package__:
    from . import pyramid as dem
else:
    import pyramid as dem

CELLS, SIDE, ROWS, COLS = 512, 514, 90, 180
GROUPS = 36 * 18
NATIVE = ROWS * COLS
VERSION = "ldem256-v1"
PIN = Path(__file__).with_name("public_pin.json")


def pack_dn(dn):
    # Independent rows of signed 16-bit modular differences, zigzag, split byte planes.
    delta = np.diff(dn.astype(np.int16, copy=False), axis=1, prepend=np.int16(0))
    u = ((delta << 1) ^ (delta >> 15)).astype("<i2", copy=False)
    return u.reshape(-1).view(np.uint8).reshape(-1, 2).T.tobytes()


def unpack_dn(raw, size=SIDE):
    z = np.frombuffer(raw, np.uint8).reshape(2, -1).T.copy().view("<u2").reshape(size, size)
    d = (z >> 1).astype(np.int32) ^ -(z & 1).astype(np.int32)
    return np.cumsum(d, axis=1, dtype=np.int16)


def slab(maps, key):
    y, x = divmod(key, COLS)
    data = np.empty((SIDE, SIDE), dtype="<i2")
    top, left = y*CELLS-1, x*CELLS-1
    low, high = max(0, top), min(2*dem.ROWS, top + SIDE)
    for a, r, k, h in dem.segments(low, high, dem.ROWS):
        k += low-top
        for b, c, j, w in dem.segments(left, left+SIDE, dem.COLS):
            data[k:k+h,j:j+w] = maps[a,b][r:r+h,c:c+w]
    if low > top:
        data[0] = data[1]
    if high < top + SIDE:
        data[-1] = data[-2]
    return data


def extrema(data):
    # Each 16 x 16 sample block needs one extra pixel on every side to bound
    # all four interpolation weights, including points exactly on a cell edge.
    spans = np.lib.stride_tricks.sliding_window_view(data, (18, 18))[::16,::16]
    return np.stack((spans.min(axis=(2,3)), spans.max(axis=(2,3)))).astype("<i2")


def save(path, raw, resume):
    if path.is_symlink():
        raise ValueError(f"Unexpected link {path}")
    if resume and path.exists() and path.stat().st_size < 600000:
        try:
            stream = zlib.decompressobj()
            data = stream.decompress(path.read_bytes(), len(raw)+1)
            if stream.eof and not stream.unused_data and data == raw:
                return path.stat().st_size
        except zlib.error:
            pass
    compressed = zlib.compress(raw, 1)
    if zlib.decompress(compressed) != raw:
        raise ValueError("Compression roundtrip failed")
    tmp = path.with_suffix(".part")
    if tmp.is_symlink():
        raise ValueError("Unexpected partial file link")
    tmp.write_bytes(compressed)
    tmp.replace(path)
    return len(compressed)


def expected_paths():
    return {f"{kind}/{key}.bin" for kind,count in (("g",NATIVE), ("b",GROUPS))
            for key in range(count)} | {"index.bin"}


def render(grid, directory, threads, resume):
    """Fixed ordering, bounded memory. Hash decompressed bytes across zlib versions."""
    maps = {key: np.memmap(f, mode="r", dtype="<i2", shape=dem.SHAPE)
            for key, (f, _) in grid.files.items()}
    pole = [sum(int(maps[h, b][0 if not h else -1].sum(dtype=np.int64))
                for b in (0,1))/(2*dem.COLS) for h in (0,1)]
    directory.mkdir(parents=True, exist_ok=True)
    for name in ("g","b"):
        sub = directory/name
        if sub.is_symlink():
            raise ValueError("Pack folders may not be links")
        sub.mkdir(exist_ok=True)
    digests = bytearray(struct.pack("<dd", *pole))
    boxes = np.empty((2, ROWS*32, COLS*32), dtype="<i2")
    total = maximum = 0

    def produce(k):
        d = slab(maps, k)
        wire = pack_dn(d)
        if not np.array_equal(unpack_dn(wire), d):
            raise ValueError(f"Integer roundtrip failed at {k}")
        bounds = extrema(d)
        return bounds, hashlib.sha256(wire).digest(), save(directory/"g"/f"{k}.bin", wire, resume)

    with futures.ThreadPoolExecutor(max_workers=threads) as pool:
        for y in range(ROWS):
            grid.unchanged()
            for x,(bounds,digest,size) in enumerate(pool.map(produce,range(y*COLS,(y+1)*COLS))):
                boxes[:, y*32:y*32+32,x*32:x*32+32] = bounds
                digests.extend(digest)
                total += size
                maximum = max(size, maximum)
            if y%5 == 4 or y == 0:
                print(f"{(y+1)*COLS:,} / {NATIVE:,} native regions verified. {total/1e9:.2f} GB",flush=True)
    for k in range(GROUPS):
        y, x = divmod(k,36)
        raw = boxes[:,y*160:y*160+160,x*160:x*160+160].tobytes()
        size = save(directory/"b"/f"{k}.bin", raw, resume)
        total += size
        maximum = max(maximum, size)
        digests.extend(hashlib.sha256(raw).digest())
    grid.unchanged()
    index_hash = hashlib.sha256(digests).hexdigest()
    if json.loads(PIN.read_bytes())["sha256"] != index_hash:
        raise ValueError("Pack disagrees with the frozen digest. Do not publish.")
    if (directory/"index.bin").is_symlink():
        raise ValueError("Unexpected index link")
    (directory/"index.bin").write_bytes(digests)
    check_names(directory)
    return dict(version=VERSION, sha256=index_hash, files=NATIVE+GROUPS+1,
                bytes=total+len(digests), maxBytes=max(maximum,len(digests)),
                source=grid.manifest(), poleMeanDN=pole)


def check_names(path):
    names=set()
    for f in path.rglob("*"):
        if f.is_symlink():
            raise ValueError(f"Unexpected link {f}")
        if f.is_file():
            names.add(f.relative_to(path).as_posix())
    if names != expected_paths():
        raise ValueError("Missing or unexpected files in public pack. Use a new empty location.")


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data",required=True)
    parser.add_argument("--out",type=Path,required=True,help="New folder for public terrain only")
    parser.add_argument("--resume",action="store_true")
    parser.add_argument("--threads",type=int,choices=range(1,9),default=3)
    a=parser.parse_args()
    dest=a.out.resolve()
    if dest.exists() and not a.resume:
        parser.error("Output exists. Use --resume to revalidate this generated pack.")
    if dest.is_relative_to(Path(__file__).resolve().parents[2]):
        parser.error("Choose a destination outside the repository.")
    if not a.resume and shutil.disk_usage(dest.parent).free<4_000_000_000:
        parser.error("Allow at least 4 GB of free space for the public terrain.")
    grid=dem.Grid.open(a.data)
    allowed = expected_paths() | {p.replace('.bin','.part') for p in expected_paths()}
    if dest.exists() and any(p.is_symlink() or (p.is_file() and p.relative_to(dest).as_posix() not in allowed)
                             for p in dest.rglob("*")):
        parser.error("Choose a dedicated pack folder. Unrelated files detected.")
    report=render(grid, dest, a.threads, a.resume)
    print(json.dumps(report,indent=2))


if __name__=="__main__":
    main()
