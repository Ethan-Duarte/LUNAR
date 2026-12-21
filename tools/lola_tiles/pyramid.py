"""Registered LOLA v4.0 LDEM_256 quadrants. No network or metadata inference."""
from __future__ import annotations

from dataclasses import dataclass
import hashlib
import json
import math
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
PRODUCTS = json.loads((HERE / "products.json").read_bytes())
NATIVE = 256
LEVELS = (32, 64, 128, 256)
SIZE = 256
EDGE = SIZE + 2
BYTES = EDGE * EDGE * 2
DTYPE = np.dtype("<i2")
ROWS, COLS = NATIVE * 90, NATIVE * 180
SHAPE = ROWS, COLS
FRAME = "Mean Earth/Polar Axis of DE421"
FORMAT = "lunar-lola-v1"
# Measured PDS checks from Run 49. These are containing-cell samples, not interpolation.
CONTROLS = (
    ("C1", -89.4398, 222.83, 1958.0),
    ("C2", -89.313, 245.98, 1693.0),
    ("equator", 0, 0, -712.5),
    ("seam_east", 0, 359.999, -722.0),
    ("north", 85, 40, -1020.5),
    ("farside", 10, 180, 3950.5),
)


def locate(path):
    root = Path(path).expanduser().resolve()
    first = PRODUCTS[0]["id"] + ".IMG"
    for rel in (".", "256ppd", "lola/256ppd", "data/lola/256ppd"):
        if (root / rel / first).is_file():
            return root / rel
    raise ValueError(f"Cannot locate {first} in {root}. Choose the science folder or its data/lola/256ppd folder.")


def position(lat, lon, ppd):
    """Return the global cell that contains the requested point, row first."""
    if not math.isfinite(lon) or not -90 <= lat <= 90 or ppd not in LEVELS:
        raise ValueError("Need finite east longitude, latitude -90..90 and a supported level")
    j = min(180 * ppd - 1, math.floor((90 - lat) * ppd))
    i = math.floor((lon % 360) * ppd) % (360 * ppd)
    return j, i


def tile_shape(ppd):
    if ppd not in LEVELS:
        raise ValueError("Unsupported LOLA level")
    return math.ceil(360 * ppd / SIZE), math.ceil(180 * ppd / SIZE)


def selected(ppd, center=None, radius=0.0):
    """Intersect a latitude/longitude box, not a distance circle. Yield west-column then row."""
    nx, ny = tile_shape(ppd)
    if center is None:
        columns, rows = range(nx), range(ny)
    else:
        lat, lon = center
        position(lat, lon, ppd)
        if not 0 <= radius <= 180:
            raise ValueError("Expected a half-width in [0,180] degrees")
        x = lon % 360
        a, b = (math.floor(k * ppd / SIZE) for k in (x-radius, x+radius))
        columns = sorted({v % nx for v in range(a, b+1)})
        top = position(min(90, lat+radius), lon, ppd)[0] // SIZE
        end = position(max(-90, lat-radius), lon, ppd)[0] // SIZE
        rows = range(top, end+1)
    for y in rows:
        for x in columns:
            yield x, y


def segments(lo, hi, width):
    """Break a run into input file, local index, output index and length."""
    at = lo
    while at < hi:
        q, offset = divmod(at, width)
        n = min(width-offset, hi-at)
        yield q % 2, offset, at-lo, n
        at += n


def render(source, ppd, x, y):
    """Read a small source window. Average complete native blocks before padding.

    Every result is little-endian DN, including the one-cell shared halo.
    Reads never traverse a file boundary, even at the equator or longitude wrap.
    """
    nx, ny = tile_shape(ppd)
    if not (0 <= x < nx and 0 <= y < ny):
        raise ValueError("Tile out of bounds")
    ratio = NATIVE // ppd
    first, west = y * SIZE - 1, x * SIZE - 1
    top = max(0, first)
    bottom = min(180 * ppd, first + EDGE)
    out = np.empty((EDGE, EDGE), dtype=DTYPE)
    for hemi, row, dy, height in segments(top, bottom, 90 * ppd):
        dy += top - first
        for side, col, dx, width in segments(west, west+EDGE, 180 * ppd):
            d = source(hemi, side, row*ratio, col*ratio, height*ratio, width*ratio)
            if ratio > 1:
                # 64 * 32768 fits comfortably in signed int32. Power-of-two division is exact.
                total = d.reshape(height, ratio, width, ratio).sum(axis=(1, 3), dtype=np.int32)
                d = np.rint(total / (ratio * ratio))
            out[dy:dy+height, dx:dx+width] = d
    if top > first:
        out[0, :] = out[1, :]
    if bottom < first + EDGE:
        out[bottom-first:, :] = out[bottom-first-1, :]
    return out


def stamp(p):
    st = p.stat()
    return st.st_size, st.st_mtime_ns, st.st_ino


def authenticate(img, pin):
    a = hashlib.md5(usedforsecurity=False)
    b = hashlib.sha256()
    with img.open("rb") as f:
        while chunk := f.read(4 * 1024**2):
            a.update(chunk)
            b.update(chunk)
    if a.hexdigest() != pin["image_md5"] or b.hexdigest() != pin["image_sha256"]:
        raise ValueError(f"PDS MD5 or local SHA-256 mismatch for {img.name}")


def check_receipt(path, required):
    if not path.exists() and not required:
        return
    if not path.is_file():
        raise ValueError("Quick check requires the verified science kit receipt.json")
    data = json.loads(path.read_bytes())
    records = data.get("products", [])
    if (data.get("ppd") != NATIVE or data.get("horizontal_frame") != FRAME or
            len(records) != 4 or {r["id"]: r for r in records} != {p["id"]: p for p in PRODUCTS}):
        raise ValueError("This receipt does not match the four pinned PDS V4.0 products")


@dataclass
class Grid:
    files: dict
    verification: str

    @classmethod
    def open(cls, path, quick=False):
        if np.dtype(np.intp).itemsize < 8:
            raise ValueError("Use 64-bit Python and NumPy to read the full global grid")
        folder = locate(path)
        check_receipt(folder / "receipt.json", quick)
        files = {}
        for p in PRODUCTS:
            stem = folder / p["id"]
            label, img = stem.with_suffix(".LBL"), stem.with_suffix(".IMG")
            if label.exists() or quick:
                if not label.is_file() or label.stat().st_size != p["label_bytes"]:
                    raise ValueError(f"Missing or incomplete PDS label {label.name}")
                if hashlib.sha256(label.read_bytes()).hexdigest() != p["label_sha256"]:
                    raise ValueError(f"PDS label hash mismatch for {label.name}")
            before = stamp(img)
            if before[0] != p["image_bytes"]:
                raise ValueError(f"Wrong byte count for {img.name}")
            if not quick:
                print(f"Verifying {img.name} (SHA-256 and PDS MD5)...", flush=True)
                authenticate(img, p)
            files[int(p["north"] == 0), int(p["west"] == 180)] = (img, before)
        grid = cls(files, "receipt-labels-sizes-controls" if quick else "sha256-md5-controls")
        grid.controls()
        return grid

    def unchanged(self):
        if any(stamp(path) != before for path, before in self.files.values()):
            raise ValueError("Source changed during use. Stop the server and recheck the grid.")

    def window(self, hemi, side, row, col, height, width):
        path, _ = self.files[hemi, side]
        # Restrict each read-only mapping to the rows needed for one window.
        layer = np.memmap(path, mode="r", dtype=DTYPE, offset=2*COLS*row, shape=(height, COLS))
        return layer[:, col:col+width]

    def tile(self, ppd, x, y):
        self.unchanged()
        return render(self.window, ppd, x, y).tobytes()

    def controls(self):
        for site, lat, lon, expected in CONTROLS:
            j, i = position(lat, lon, NATIVE)
            tile = np.frombuffer(self.tile(NATIVE, i//SIZE, j//SIZE), dtype=DTYPE).reshape(EDGE, EDGE)
            if float(tile[1+j%SIZE, 1+i%SIZE]) * .5 != expected:
                raise ValueError(f"Containment or height mismatch at {site}")

    def manifest(self):
        return dict(format=FORMAT, ppd=list(LEVELS), size=SIZE, gutter=1, scale=.5,
                    radius=1737400, encoding="int16-le", frame=FRAME, origin="0E,90N",
                    registration="pixel centres. eastward columns and southward rows",
                    downsample="uniform native DN block mean, nearest integer ties to even",
                    source="NASA PDS / LRO LOLA LDEM_256 V4.0 (2019-06-03)",
                    verification=self.verification,
                    imageSha256={p["id"]: p["image_sha256"] for p in PRODUCTS})


def seam_check(grid):
    """Global binary continuity check, independent of real topographic jumps."""
    counts = {}
    for level in LEVELS:
        nx, ny = tile_shape(level)
        def read(x, y):
            data = grid.tile(level, x, y)
            return np.frombuffer(data, dtype=DTYPE).reshape(EDGE, EDGE)
        comparisons = 0
        for col in (0, nx // 2):
            for row in (0, ny // 2, ny - 1):
                left, right = read((col-1) % nx, row), read(col, row)
                if not np.array_equal(left[:, -2:], right[:, :2]):
                    raise ValueError(f"East/west tile seam failed at {level}/{col}/{row}")
                comparisons += 1
        for col in (0, nx//2, nx-1):
            for row in sorted({ny//2, ny//2 + 1}):
                above, below = read(col, row-1), read(col, row)
                if not np.array_equal(above[-2:, :], below[:2, :]):
                    raise ValueError(f"North/south tile seam failed at {level}/{col}/{row}")
                comparisons += 1
        counts[str(level)] = comparisons
    return counts


def corner_check(grid):
    """Compare tiles at each level against separate PDS range samples."""
    corners = json.loads((HERE / "corners.json").read_bytes())
    counts = {}
    for level in LEVELS:
        ratio, count = NATIVE // level, 0
        for p in PRODUCTS:
            for row in ("top", "bottom"):
                for col in ("left", "right"):
                    values = corners[p["id"]][row][col]
                    j = (90 - p["north"]) * level + (0 if row == "top" else 90*level - 8//ratio)
                    i = p["west"] * level + (0 if col == "left" else 180*level - 8//ratio)
                    data = grid.tile(level, i//SIZE, j//SIZE)
                    a = np.frombuffer(data, dtype=DTYPE).reshape(EDGE, EDGE)
                    for y in range(0, 8, ratio):
                        for x in range(0, 8, ratio):
                            # Scalar check independent of NumPy block averaging.
                            mean = sum(sum(v[x:x+ratio]) for v in values[y:y+ratio]) / (ratio**2)
                            if a[1+j%SIZE+y//ratio, 1+i%SIZE+x//ratio] != round(mean):
                                raise ValueError(f"Corner mismatch at {p['id']} {row} {col}, {level} ppd")
                            count += 1
        counts[str(level)] = count
    return counts
