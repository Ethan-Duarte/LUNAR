"""Build numerical regression controls from LUNAR's shipping rasters and sky table.

Run from any directory with Python 3.10+, NumPy, SciPy and Pillow. No network
or TypeScript execution is involved. The browser and this implementation use
the same observer, sampling contract and data. They can share physical errors.
"""
from __future__ import annotations

import argparse
from hashlib import sha256
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

ROOT = Path(__file__).resolve().parents[3]
DATA = ROOT / "frontend/public/data"
RADIUS_M = 1_737_400
OBSERVER_M = 2
STEP_DEG = 0.5
SAMPLE_COUNT = 105_192  # Hourly 2024-01-01 through 2036-01-01, stop exclusive

# Retain the geographic coverage and resolution of the old regression suite.
# Positions are inputs only. No archived elevation or illumination values enter
# the calculation. The final control isolates the crest patch's contribution.
SITES = [
    ("polar-ridge", -89.45, 222.7, None),
    ("polar-shackleton", -89.67, 129.2, None),
    ("polar-malapert", -85.99, 357.1, None),
    ("polar-nobile", -85.2, 31.0, None),
    ("polar-haworth", -87.5, 355.0, None),
    ("polar-edge", -81.0, 60.0, None),
    ("apollo17", 20.1911, 30.7723, "apollo-17"),
    ("apollo15", 26.13239, 3.6333, "apollo-15"),
    ("im1", -80.13, 1.44, "im-1-odysseus"),
    ("cy3", -69.3741, 32.32, "chandrayaan-3"),
    ("apollo11-offset", 0.674149, 23.802942, "apollo-11"),
    ("global-only", 30.0, -100.0, None),
    ("crest-centre", -89.44715, -137.151498, "connecting-ridge"),
    ("shackleton-rim", -89.78, -155.7, "shackleton-rim"),
    ("gerlache", -88.67, -68.2, "de-gerlache-rim"),
    ("malapert", -85.964, -2.319, "malapert-massif"),
    ("crest-detail", -89.4399, 222.8524, "connecting-ridge"),
    ("im2", -84.7906, 29.1957, "im-2-athena-20m"),
    ("lcross", -84.6796, -48.7093, "lcross-centaur-20m"),
    ("griffin", -85.28, 53.27, "griffin-1-20m"),
    ("im1-detail", -80.13, 1.44, "im-1-odysseus-20m"),
    ("crest-regional", -89.4399, 222.8524, None),
]


def read_json(path):
    return json.loads((DATA / path).read_text(encoding="utf8"))


def heights(name, scale=0.5, offset=-10_000):
    with Image.open(DATA / name) as image:
        pixels = np.asarray(image)
        code = pixels[:, :, 0].astype(np.uint16) * 256 + pixels[:, :, 1]
    # Match the stored height precision; perform geometry/interpolation in double.
    result = (code.astype(float) * scale + offset).astype(np.float32)
    result[code == 0] = np.nan
    return result


class Elevation:
    """Stereographic tiles sampled finest first, with cylindrical fallback."""

    def __init__(self):
        globe = read_json("globe/globe.json")["dem"]
        self.world = heights("globe/" + globe["file"])
        polar = read_json("terrain/sp_meta.json")
        assert polar["radius_m"] == RADIUS_M
        self.regional = []
        for rec in reversed(polar["levels"]):
            assert rec["y_max_m"] == -rec["x_min_m"] == rec["size"] * rec["pixel_m"] / 2
            raster = heights("terrain/" + rec["file"])
            self.regional.append((-np.pi / 2, 0.0, rec["pixel_m"], raster))
        self.index = read_json("patches/patches.json")
        assert self.index["radius_m"] == RADIUS_M

    def select(self, patch):
        self.tiles = []
        if patch:
            entry = next(p for p in self.index["patches"] if p["id"] == patch)
            lat, lon = np.deg2rad([entry["lat"], entry["lon"]])
            for rec in [entry] + ([entry["outer"]] if entry.get("outer") else []):
                raster = heights(
                    "patches/" + rec["file"], entry.get("height_scale_m", .5),
                    entry.get("height_offset_m", -10_000),
                )
                self.tiles.append((lat, lon, rec.get("pixel_m", self.index["pixel_m"]), raster))
        self.tiles.extend(self.regional)

    def sample(self, lat, lon):
        out = np.full(lat.shape, np.nan)
        for origin, meridian, pitch, raster in self.tiles:
            # A latitude-only rejection avoids expensive work at distant sites.
            extent = raster.shape[0] * pitch / np.sqrt(2) / RADIUS_M
            mask = ~np.isfinite(out) & (abs(lat - origin) <= extent)
            if not np.any(mask):
                continue
            latitude, dl = lat[mask], lon[mask] - meridian
            y = np.sin(latitude)
            x = np.cos(latitude) * np.cos(dl)
            factor = 2 * RADIUS_M / (pitch * (1 + np.sin(origin)*y + np.cos(origin)*x))
            east = factor * np.cos(latitude) * np.sin(dl)
            north = factor * (np.cos(origin)*y - np.sin(origin)*x)
            centre = (raster.shape[0] - 1) / 2
            out[mask] = map_coordinates(
                raster, [centre - north, centre + east], order=1, output=float, cval=np.nan,
            )
        missing = ~np.isfinite(out)
        if np.any(missing):
            height, width = self.world.shape
            row = np.clip((.5 - lat[missing] / np.pi) * height - .5, 0, height - 1)
            col = (.5 + lon[missing] / (2 * np.pi)) * width - .5
            out[missing] = map_coordinates(
                self.world, [row, col], order=1, output=float, mode="grid-wrap",
            )
        if not np.isfinite(out).all():
            raise ValueError("Unresolved terrain in skyline control")
        return out


def sample_ranges():
    # Contract: 20 m increments to 10 km, then 0.2% increments through 300 km.
    grid = list(range(20, 10_001, 20))
    distance = 10_000.
    while distance < 300_000:
        distance += distance * .002
        if distance <= 300_000:
            grid.append(distance)
    return np.array(grid)


def profile(dem, latitude, longitude):
    lat, lon = np.deg2rad([latitude, longitude])
    ground = dem.sample(np.array([lat]), np.array([lon]))[0]
    distance = sample_ranges()
    angle = distance / RADIUS_M
    sine, cosine = np.sin(angle), np.cos(angle)
    elevations, ranges = [], []
    for az in np.split(np.deg2rad(np.arange(0, 360, STEP_DEG)), 12):
        # Spherical forward geodesic in latitude/longitude. Avoid inverse sine
        # near the pole. Latitude and azimuth are independent of ground height.
        north = sine * np.cos(az[:, None])
        east = sine * np.sin(az[:, None])
        meridian = np.cos(lat)*cosine - np.sin(lat)*north
        z = np.sin(lat)*cosine + np.cos(lat)*north
        target_lat = np.arctan2(z, np.hypot(meridian, east))
        target_lon = lon + np.arctan2(east, meridian)
        surface = RADIUS_M + dem.sample(target_lat, target_lon)
        # Compare slopes, then take arctangent only at the limiting range.
        slopes = (cosine - (RADIUS_M + ground + OBSERVER_M) / surface) / sine
        peaks = slopes.argmax(axis=1)
        elevations.extend(np.rad2deg(np.arctan(slopes[np.arange(len(az)), peaks])))
        ranges.extend(distance[peaks])
    return dict(
        surface_m=round(float(ground), 6), elev_deg=np.round(elevations, 7).tolist(),
        range_m=np.round(ranges, 3).tolist(),
    )


def illumination(control):
    """Evaluate the upper limb of each of 24 solar-disc strips, hourly."""
    meta = read_json("ephem/ephem.json")
    assert meta["t0_utc"] == "2024-01-01T00:00:00Z" and meta["step_s"] == 3600
    records = np.fromfile(DATA / "ephem/ephem.bin", dtype="<f4").reshape(-1, 8)
    assert len(records) == meta["count"] == SAMPLE_COUNT + 1
    records = records[:SAMPLE_COUNT].astype(float)
    xyz = records[:, :3] * (records[:, 3] / np.linalg.norm(records[:, :3], axis=1))[:, None]
    lat, lon = np.deg2rad([control["lat"], control["lon"]])
    x, y, z = xyz.T
    east = y * np.cos(lon) - x * np.sin(lon)
    meridian = x * np.cos(lon) + y * np.sin(lon)
    north = z * np.cos(lat) - meridian * np.sin(lat)
    up = z * np.sin(lat) + meridian * np.cos(lat)
    up -= (RADIUS_M + control["surface_m"] + OBSERVER_M) / 1000
    az = np.rad2deg(np.arctan2(east, north))
    elevation = np.arctan2(up, np.hypot(east, north))
    radius = np.rad2deg(np.arcsin(695_700 / np.hypot(up, np.hypot(east, north))))
    visible = np.zeros(SAMPLE_COUNT, dtype=bool)
    knots = np.arange(0., 360., STEP_DEG)
    for centre in np.arange(-23, 24, 2) / 24:
        edge = np.rad2deg(elevation) + np.sqrt(1 - centre**2) * radius
        bearing = az + centre * radius / np.cos(elevation)
        visible |= edge > np.interp(bearing, knots, control["elev_deg"], period=360)
    bounds = np.flatnonzero(np.diff(np.r_[False, ~visible, False])).reshape(-1, 2)
    longest = max((int(stop-start) for start, stop in bounds), default=0)
    return dict(lit_hours=int(visible.sum()), longest_dark_hours=longest)


def main():
    global DATA
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "qa/reference/skyline.json")
    parser.add_argument("--data", type=Path, default=DATA, help="Alternative frontend/public/data tree")
    args = parser.parse_args()
    DATA = args.data
    terrain = Elevation()
    results = []
    for name, lat, lon, patch in SITES:
        terrain.select(patch)
        control = dict(name=name, lat=lat, lon=lon, patch=patch,
                       observer_height_m=OBSERVER_M, az_step_deg=STEP_DEG)
        control.update(profile(terrain, lat, lon))
        if name in ("crest-detail", "crest-regional"):
            control["sun"] = illumination(control)
        results.append(control)
        print(name, control["surface_m"], control.get("sun", ""), flush=True)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(results, separators=(",", ":"), allow_nan=False).encode() + b"\n"
    args.output.write_bytes(raw)
    print(sha256(raw).hexdigest(), args.output)


if __name__ == "__main__":
    main()
