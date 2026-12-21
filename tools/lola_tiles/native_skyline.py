"""Explicit sensitivity run on the full registered LDEM grid, independent of display LOD."""
import math
import numpy as np

RADIUS = 1737400.
ROWS, COLS = 90*256, 180*256


def interpolate(maps, latitude, longitude):
    """Bilinear metres above reference sphere. Centre registration, north first."""
    row = np.clip((90.-np.asarray(latitude))*256-.5, 0., 2*ROWS-1.)
    col = np.mod(longitude, 360.)*256-.5
    r = np.floor(row).astype(np.int64)
    c = np.floor(col).astype(np.int64)
    dr, dc = row-r, col-c

    def gather(y, x):
        j, i = np.broadcast_arrays(np.minimum(y, 2*ROWS-1), x % (2*COLS))
        output = np.empty(j.shape, np.float64)
        for (south, west), grid in maps.items():
            mask = ((j >= ROWS) == south) & ((i >= COLS) == west)
            if np.any(mask):
                output[mask] = grid[j[mask]-south*ROWS, i[mask]-west*COLS]
        return output
    upper = gather(r,c)*(1-dc) + gather(r,c+1)*dc
    lower = gather(r+1,c)*(1-dc) + gather(r+1,c+1)*dc
    metres = .5 * ((1-dr)*upper + dr*lower)
    # No cylindrical pixel is centred exactly on either pole. Interpolate the last
    # half-cell to one value per pole so the singular point never depends on longitude.
    lat = np.asarray(latitude)
    cap = np.maximum(0., 1. - (90.-np.abs(lat))*512.)
    if np.any(cap > 0):
        for south in (0,1):
            mask = (cap > 0) & ((lat < 0) == south)
            if not np.any(mask):
                continue
            k = ROWS-1 if south else 0
            pole = .25 * sum(float(np.mean(maps[south,side][k])) for side in (0,1))
            metres = np.where(mask,(1-cap)*metres+cap*pole,metres)
    return metres


def trace(lat, lon, mast, sample):
    """Match frontend horizon.ts. ENU bearings, 20 m first sample, spherical curvature."""
    ground = float(sample(lat, lon))
    eye = RADIUS + ground + mast
    path = []
    d = 20.
    while d <= 300000:
        path.append(d)
        d += max(20., .002*d)
    dist = np.array(path)
    u, v = np.cos(dist/RADIUS), np.sin(dist/RADIUS)
    p = math.radians(lat)
    co, si = math.cos(p), math.sin(p)
    horizon, ranges = [], []
    for start in range(0,720,40):
        a = np.radians(.5*np.arange(start,start+40))[:,None]
        # In a frame rotated to the observer meridian, Y is east and Z north.
        x = co*u-si*np.cos(a)*v
        y = np.sin(a)*v
        z = si*u+co*np.cos(a)*v
        latitude = np.degrees(np.arctan2(z, np.hypot(x,y)))
        longitude = lon + np.degrees(np.arctan2(y,x))
        radial = RADIUS + sample(latitude,longitude)
        el = np.arctan2(radial*u-eye, radial*v)
        indices = el.argmax(axis=1)
        horizon.extend(np.degrees(el[np.arange(40),indices]).tolist())
        ranges.extend((dist[indices]/1000.).tolist())
    return dict(lat=lat, lon=lon, observerHeightM=mast, azStepDeg=.5, hM=ground,
                elevDeg=horizon, distKm=ranges, perBearing=len(path), radiusM=RADIUS,
                maxRangeKm=300, product="LDEM_256", method="pixel-centre bilinear")


def calculate(grid, lat, lon, mast):
    if not (-90 <= lat <= 90 and -360 <= lon <= 360 and 0 <= mast <= 1000):
        raise ValueError("Outside supported latitude, longitude or observer range")
    grid.unchanged()
    # Map read-only on 64-bit systems. Per-request references are released on return.
    maps = {k: np.memmap(f, mode="r", dtype="<i2", shape=(ROWS,COLS))
            for k, (f, _) in grid.files.items()}
    if len(maps) != 4:
        raise ValueError("Incomplete map set")
    caps = 0
    def sample(a,b):
        nonlocal caps
        caps += int(np.count_nonzero(np.abs(a)>90.-.5/256))
        return interpolate(maps,a,b)
    result = trace(lat,lon,mast,sample)
    result["polarCapSamples"] = caps
    result["poleRule"] = "Last half-cell tapers to mean of nearest ring. Inferred elevation."
    grid.unchanged()
    return {**result, "source":grid.manifest()}
