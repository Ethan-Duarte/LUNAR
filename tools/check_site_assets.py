"""Check encoded LUNAR patch coverage and measure fine/outer joins offline.

Run after prepare_site_patches.py. Use --previous PATH to compare against
a separate checkout's frontend/public/data/patches directory. A difference
from the previous encoding is a diagnostic, not an absolute accuracy test.
"""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

ROOT = Path(__file__).resolve().parents[1]


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def decode(folder, spec, entry):
    with Image.open(folder / spec["file"]) as image:
        pixels = np.asarray(image.convert("RGB"))
    codes = 256 * pixels[..., 0].astype("int32") + pixels[..., 1]
    heights = codes * entry.get("height_scale_m", .5) + entry.get("height_offset_m", -10000.)
    heights[codes == 0] = np.nan
    return heights


def errors(z):
    z = z[np.isfinite(z)]
    if not z.size:
        raise ValueError("No overlapping valid pixels")
    return dict(n=int(z.size), rms_m=round(float(np.mean(z*z)**.5), 6),
                max_abs_m=round(float(np.abs(z).max()), 6),
                p95_abs_m=round(float(np.percentile(np.abs(z), 95)), 6))


def join(inner, outer, pitch_ratio):
    """Compare both grids at the same positions around the last inner pixel ring."""
    n = inner.shape[0]
    ring = np.ones((n, n), bool)
    ring[1:-1, 1:-1] = False
    y, x = np.nonzero(ring)
    coords = (np.asarray([y, x]) + .5 - n / 2) * pitch_ratio + outer.shape[0] / 2 - .5
    interpolated = map_coordinates(outer, coords, order=1, mode="constant", cval=np.nan)
    return errors(inner[ring] - interpolated)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--previous", type=Path)
    parser.add_argument("--output", type=Path, help="Optional report destination")
    args = parser.parse_args()
    receipts = ROOT / "development/rc1/terrain"
    data = ROOT / "frontend/public/data"
    for texture in json.loads((receipts / "globe_images.json").read_text()):
        image = data / "globe" / texture["file"]
        if digest(image) != texture["output_sha256"]:
            raise ValueError(f"Texture hash mismatch: {image}")
        with Image.open(image) as loaded:
            loaded.load()
            if loaded.size != (texture["width"], texture["height"]):
                raise ValueError(f"Texture dimensions changed: {image}")
    folder = data / "patches"
    index = json.loads((folder / "patches.json").read_text())
    ledger = json.loads((receipts / "site_patch_build.json").read_text())["patches"]
    old = {}
    if args.previous:
        old = {p["id"]: p for p in json.loads((args.previous / "patches.json").read_text())["patches"]}
    ids = [p["id"] for p in index["patches"]]
    if len(set(ids)) != len(ids) or set(ids) != set(ledger):
        raise ValueError("Duplicate or missing patch receipts")
    files, joins = {}, {}
    for entry in index["patches"]:
        key = entry["id"]
        records = {x["file"]: x for x in ledger[key]}
        levels = []
        for spec in ([entry, entry["outer"]] if "outer" in entry else [entry]):
            name = spec["file"]
            record = records.pop(name)
            alt = decode(folder, spec, entry)
            n = spec.get("size", index["size"])
            if alt.shape != (n,n) or record["sha256"] != digest(folder / name):
                raise ValueError(f"File hash or dimensions changed: {name}")
            valid = np.isfinite(alt)
            if not valid.any() or valid.mean() != record["valid_fraction"]:
                raise ValueError(f"Invalid coverage: {name}")
            if not np.isclose(1-valid.mean(), spec["nodata_fraction"], atol=1e-10):
                raise ValueError(f"Incorrect coverage metadata: {name}")
            if not np.allclose([np.nanmin(alt), np.nanmax(alt)], [spec["min_m"],spec["max_m"]]):
                raise ValueError(f"Incorrect elevation bounds: {name}")
            files[name] = dict(pixels=alt.size, missing=int((~valid).sum()))
            if args.previous:
                ref = old[key]
                previous = decode(args.previous, ref if spec is entry else ref["outer"], ref)
                files[name].update(previous_minus_current=errors(previous - alt),
                                   mask_changes=int(np.count_nonzero(np.isfinite(previous) != valid)))
            levels.append(alt)
        if records:
            raise ValueError(f"Unused records for {key}")
        if len(levels) == 2:
            ratio = entry.get("pixel_m", index["pixel_m"]) / entry["outer"]["pixel_m"]
            joins[key] = join(*levels, ratio)
    result = dict(site_ids=len(ids), files=files, inner_minus_outer_at_inner_perimeter=joins)
    if args.output:
        args.output.write_text(json.dumps(result, indent=2) + "\n")
    print(f"Checked {len(ids)} site IDs, {len(files)} rasters, {len(joins)} joins and three textures.")
    print("Missing pixels:", sum(v["missing"] for v in files.values()))
    print("Largest pointwise inner/outer mismatch, m:", max(x["max_abs_m"] for x in joins.values()))


if __name__ == "__main__":
    main()
