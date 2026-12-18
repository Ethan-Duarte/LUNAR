"""Grab a fixed native LOLA window spanning both C1 and C2, using verified HTTP ranges."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import argparse
import hashlib
import json
import sys

import numpy as np
import rasterio
from rasterio.windows import from_bounds, transform

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "engine"))
from scripts.fetch_validation_data import RangeFile, ASSETS, fetch, digest

BASE = "https://pgda.gsfc.nasa.gov/data/LOLA_20mpp/"
PRODUCTS = {
    "LDEM_80S_20MPP_ADJ.TIF": 2696082051,
    "LDEC_80S_20MPP_ADJ.TIF": 1289746965,
    "LDEM_80S_20MPP_ADJ_ERR.TIF": 3954709201,
}
BOUNDS = (-32000, -26000, 2000, 4000)
HERE = Path(__file__).resolve().parent
PDS = "https://imbrium.mit.edu/DATA/LOLA_GDR/POLAR/IMG/"


def fetch_whole_files(directory):
    inputs = json.loads((HERE / "comparison.json").read_text())["inputSha256"]
    keys = json.loads((HERE / "../../evidence/run44/polar-illumination.json").read_text())["kernelSha256"]
    sources = {Path(relative).name:url for relative,url in ASSETS.items()}
    for name,expected in {**keys,**inputs}.items():
        if name.endswith("(window)"):
            continue
        path = directory.resolve()/name
        url = PDS+name if name.endswith((".LBL",".IMG")) else sources[name]
        if not path.exists():
            fetch((str(path),url))
        if digest(path) != expected:
            raise ValueError("Reference input digest mismatch " + name)


def extract(item, directory):
    name, size = item
    url = BASE + name
    blocks = {}
    pinned = json.loads((HERE / "ranges" / (name+".json")).read_text())
    raw = directory / (name + ".npy")
    if raw.exists() and (directory / (name + ".json")).exists():
        if hashlib.sha256(np.load(raw, allow_pickle=False).tobytes()).hexdigest() != pinned["nativeWindowDataSha256"]:
            raise ValueError("Unexpected cached file " + name)
        return

    def open_range(path, mode="rb"):
        if path != url:
            raise FileNotFoundError(path)
        f = RangeFile(url, size)
        f.blocks = blocks
        return f

    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR"), rasterio.open(url, opener=open_range) as dataset:
        if dataset.res != (20., 20.) or dataset.crs is None:
            raise ValueError("Unexpected input geometry")
        w = from_bounds(*BOUNDS, dataset.transform)
        if any(abs(n - round(n)) > 1e-6 for n in [w.col_off, w.row_off, w.width, w.height]):
            raise ValueError("Window must align to the native grid")
        w = w.round_offsets().round_lengths()
        sub = dataset.read(1, window=w, masked=True)
        if sub.shape != (1500, 1700) or np.any(sub.mask) or not np.isfinite(sub.data).all():
            raise ValueError("Missing data in the diagnostic window")
        affine = transform(w, dataset.transform)
        if hashlib.sha256(sub.data.tobytes()).hexdigest() != pinned["nativeWindowDataSha256"]:
            raise ValueError("Changed NASA window " + name)
        np.save(raw, sub.data, allow_pickle=False)
        receipt = {
            "url": url, "objectBytes": size, "nativeWindow": [int(w.col_off), int(w.row_off), int(w.width), int(w.height)],
            "affine": list(affine), "crs": dataset.crs.to_wkt(), "dtype": str(sub.data.dtype),
            "nativeWindowDataSha256": hashlib.sha256(sub.data.tobytes()).hexdigest(),
            "rangeBlockBytes": 262144, "blockSha256": {k: hashlib.sha256(v).hexdigest() for k, v in sorted(blocks.items())},
        }
        (directory / (name + ".json")).write_text(json.dumps(receipt, indent=2) + "\n")
        print(name, len(blocks), receipt["nativeWindowDataSha256"], flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--whole-files",action="store_true",help="Also get kernels, PDS IMG/LBL and PGDA 80m (~810 MiB)")
    args = parser.parse_args()
    args.output.mkdir(exist_ok=True, parents=True)
    if args.whole_files:
        fetch_whole_files(args.output)
    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(lambda entry: extract(entry, args.output), PRODUCTS.items()))
