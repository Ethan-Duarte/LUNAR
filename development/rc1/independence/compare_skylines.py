"""Compare two paired numerical control sets without feeding either into the other."""
from __future__ import annotations

import argparse
from hashlib import sha256
import json
from pathlib import Path
from statistics import mean


def paired_delta(before, after):
    rows = []
    for a, b in zip(before, after, strict=True):
        for key in ("lat", "lon", "name", "patch", "observer_height_m", "az_step_deg"):
            if a[key] != b[key]:
                raise ValueError("Different control at " + key)
        def absolute_changes(key):
            return [abs(x-y) for x, y in zip(a[key], b[key], strict=True)]
        angle = absolute_changes("elev_deg")
        distance = absolute_changes("range_m")
        if len(angle) != 720 or len(distance) != len(angle):
            raise ValueError("Incomplete skyline at " + a["name"])
        peak = angle.index(max(angle))
        row = {
            "case": a["name"],
            "ground_change_m": round(b["surface_m"] - a["surface_m"], 6),
            "bearings": len(angle),
            "angles_changed": sum(d > 0 for d in angle),
            "max_abs_angle_deg": round(max(angle), 7),
            "rms_angle_deg": round(mean(d*d for d in angle)**.5, 9),
            "peak_azimuth_deg": peak * a["az_step_deg"] if max(angle) else None,
            "ranges_changed": sum(d > 0 for d in distance),
            "max_abs_range_change_m": round(max(distance), 3),
        }
        if "sun" in a or "sun" in b:
            row.update(before=a["sun"], after=b["sun"])
        rows.append(row)
    return rows


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ["before", "after"]:
        parser.add_argument(name, type=Path)
    args = parser.parse_args()
    original, revised = args.before.read_bytes(), args.after.read_bytes()
    report = {
        "before_sha256": sha256(original).hexdigest(),
        "after_sha256": sha256(revised).hexdigest(),
        "generator_sha256": sha256(Path(__file__).with_name("regenerate_skylines.py").read_bytes()).hexdigest(),
        "scope": "Differences after rounding angles to 1e-7 degrees and ranges to 1 mm. Same grid and sampling model.",
        "rows": paired_delta(json.loads(original), json.loads(revised)),
    }
    print(json.dumps(report, indent=2, allow_nan=False))
