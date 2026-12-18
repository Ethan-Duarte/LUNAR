"""Compare fixed C1/C2 outage timing across ground models and site ephemerides."""
from argparse import ArgumentParser
from datetime import datetime, timedelta, timezone
from pathlib import Path
import hashlib
import json
import sys

import numpy as np
import spiceypy as spice
from scipy.ndimage import map_coordinates
import rasterio

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path.insert(0, str(ROOT / "tools"))
from polar_horizon_diagnostic import RADIUS_M, direction_to_xy, read_native, trace, PolarRaster

REF = json.loads((ROOT / "development/evidence/run44/polar-illumination.json").read_text())
START = datetime(2017, 1, 1, tzinfo=timezone.utc)
HEIGHT = 2.
SITE_RADIUS_M = 11000.
STEP = .5
SUN_KM = 695700.
FRAME = REF["frame"]
PDS = {"PDS60": "LDEM_75S_60M", "PDS20": "LDEM_875S_20M"}
ADJUSTED = "LDEM_80S_20MPP_ADJ.TIF"
WIDE = "LDEM_80S_80MPP_ADJ.TIF"
COUNTS = "LDEC_80S_20MPP_ADJ.TIF"
ERROR = "LDEM_80S_20MPP_ADJ_ERR.TIF"


def sha(path):
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def stamp(hours):
    return (START + timedelta(seconds=round(3600 * float(hours)))).isoformat().replace("+00:00","Z")


def basis(site):
    lat, lon = np.radians([site["lat"],site["lon"]])
    up = np.array([np.cos(lat)*np.cos(lon), np.cos(lat)*np.sin(lon), np.sin(lat)])
    east = np.array([-np.sin(lon),np.cos(lon),0.])
    return np.array([east,np.cross(up,east),up])


def local_sky(vectors, axes):
    e, n, u = (vectors @ axes.T).T
    return np.degrees(np.arctan2(e,n)) % 360, np.degrees(np.arctan2(u,np.hypot(e,n))), np.degrees(
        np.arcsin(SUN_KM / np.linalg.norm(vectors,axis=1)))


def from_table(table, axes, ground, times):
    i = np.floor(times).astype(int)
    w = (times-i)[:,None]
    r = table[i] * (1-w) + table[i+1] * w
    centre = r[:,:3] * (r[:,3] / np.linalg.norm(r[:,:3],axis=1))[:,None]
    return centre - axes[2] * ((RADIUS_M + ground + HEIGHT)/1000)


def visible(sky, horizon, strips=15):
    """Vectorized implementation of the browser's strip quadrature."""
    az, el, radius = sky
    h = np.asarray(horizon)
    area = np.zeros_like(el)
    lit = np.zeros_like(el)
    width = radius / np.cos(np.radians(el))
    for k in range(strips):
        x = (k + .5)*2/strips - 1
        half = radius * np.sqrt(1-x*x)
        a = (az + width*x) / STEP
        index = np.floor(a).astype(int)
        f = a - index
        threshold = h[index % len(h)] * (1-f) + h[(index+1) % len(h)]*f
        area += 2*half
        lit += np.clip(el + half - threshold,0,2*half)
    return lit / area


def dark_runs(part):
    edges = np.diff(np.r_[0, (part == 0).astype(int), 0])
    return list(zip(np.flatnonzero(edges == 1), np.flatnonzero(edges == -1)))


def bracket(part, times, target):
    """Find the dark interval that contains the midpoint of the reference gap."""
    matches = [(a,b) for a,b in dark_runs(part) if times[a] <= target <= times[b-1]]
    if not matches:
        return None
    a,b = matches[0]
    if a == 0 or b == len(times):
        raise ValueError("Contact window too narrow")
    return {"firstDark":stamp(times[a]), "firstLight":stamp(times[b]),
            "sampledHours":round(float(times[b] - times[a]),6)}


def site_check(table, axes, ground, horizon, start, end):
    # Query the stationary site directly in the body-fixed frame every five minutes.
    times = np.arange((start-4)*12,(end+4)*12+1)/12
    observer = axes[2] * ((RADIUS_M+ground+HEIGHT)/1000)
    vectors = np.array([spice.spkcpo("SUN",spice.str2et(stamp(h)),FRAME,"OBSERVER",
        "LT+S",observer,"MOON",FRAME)[0][:3] for h in times])
    estimated = from_table(table,axes,ground,times)
    angles = np.arctan2(np.linalg.norm(np.cross(vectors,estimated),axis=1),
                        np.sum(vectors*estimated,axis=1))
    t_mid = (start + end)/2
    detail = {"stepMinutes":5, "numberOfEpochs":len(times),
              "maxSeparationArcsec":float(np.degrees(angles).max()*3600)}
    for key, v in [("interpolated",estimated),("spkcpo",vectors)]:
        sky = local_sky(v,axes)
        for strips in (15,101):
            f = visible(sky,horizon,strips)
            detail[key+str(strips)] = {"midpointGap":bracket(f,times,t_mid),
                "allDarkRunsInWindow":len(dark_runs(f)),
                "darkIntervals":[[stamp(times[a]),stamp(times[b])] for a,b in dark_runs(f)
                                 if 0 < a and b < len(times)]}
    return detail


def summarize(site, profile, table, ref, check=False):
    axes = basis(site)
    ground = profile["groundM"]
    horizon = np.asarray(profile["horizonDeg"], dtype=np.float32)
    if len(horizon) != round(360/STEP) or not np.isfinite(horizon).all():
        raise ValueError("Invalid skyline")
    sky = local_sky(from_table(table,axes,ground,np.arange(REF["hours"])),axes)
    part = visible(sky,horizon)
    runs = sorted(dark_runs(part),key=lambda p: p[0]-p[1])
    summary = {"groundM":float(ground), "meanDiscPct":float(part.mean()*100),
               "anySunPct":float((part>0).mean()*100),
               "longestEvents":[{"firstDark":stamp(a),"firstLight":stamp(b),
                                 "hours":int(b-a)} for a,b in runs[:3]]}
    calculated = [summary["meanDiscPct"],summary["anySunPct"],summary["longestEvents"][0]["hours"]]
    if "stats" in profile:
        np.testing.assert_allclose(calculated,profile["stats"],atol=1e-8,rtol=0)
    start = int((datetime.fromisoformat(ref["longestDarkStartUtc"])-START).total_seconds()/3600)
    end = start + int(ref["modeled"][2])
    active = np.flatnonzero(part[start:end]>0)+start
    summary["inRun44Gap"] = {"litSamples":len(active),
        "firstLit":stamp(active[0]) if len(active) else None,
        "lastLit":stamp(active[-1]) if len(active) else None,
        "maxLitDiscPct":float(part[start:end].max()*100),
        "litDiscIntegralHours":float(part[start:end].sum())}
    summary["contactKnots"] = []
    for point in (ref["contactSamples"][1],ref["contactSamples"][-1]):
        for knot in point["knots"]:
            idx = round(knot["azDeg"]/STEP) % len(horizon)
            summary["contactKnots"].append({"azDeg":knot["azDeg"],
                "elevDeg":float(horizon[idx]),"rangeKm":float(profile["distanceKm"][idx])})
    if site["name"].endswith("C2"):
        # Follow-up sample near the centre of the eight-hour PDS20 light interval.
        t = int((datetime(2018,10,19,14,tzinfo=timezone.utc)-START).total_seconds()/3600)
        az, el, radius = [float(a[t]) for a in sky]
        first = int(np.floor((az - radius/np.cos(np.radians(el)))/STEP))
        last = int(np.ceil((az + radius/np.cos(np.radians(el)))/STEP))
        summary["oct19Probe"] = {"time":stamp(t),"sunAzDeg":az,"sunElDeg":el,
            "solarRadiusDeg":radius,"visibleDiscPct":float(part[t]*100),
            "knots":[{"azDeg":i*STEP,"elevDeg":float(horizon[i]),"rangeKm":float(profile["distanceKm"][i])}
                     for i in range(first,last+1)]}
    if check:
        expected = ref["modeled"]
        np.testing.assert_allclose(calculated,expected,atol=1e-8,rtol=0)
        assert runs[0] == (start,end)
        summary["siteCheck"] = site_check(table,axes,ground,horizon,start,end)
    return summary


def window(directory, name, identities):
    path = directory / name
    raw = np.load(str(path)+".npy", allow_pickle=False)
    info = json.loads(Path(str(path)+".json").read_text())
    pinned = json.loads((HERE / "ranges" / (name+".json")).read_text())
    digest = hashlib.sha256(raw.tobytes()).hexdigest()
    if digest != info["nativeWindowDataSha256"] or digest != pinned["nativeWindowDataSha256"]:
        raise ValueError("Adjusted window digest mismatch")
    assert info["affine"][:6] == [20.,0.,-32000.,0.,-20.,4000.]
    identities[name+" (window)"] = digest
    return raw


def quality(site, windows, offset_m=0., az_deg=0.):
    """Inspect four cells entering the PGDA20 bilinear stencil, in scan order."""
    east, north, up = basis(site)
    az = np.radians(az_deg)
    angle = offset_m/RADIUS_M
    x,y = direction_to_xy(up*np.cos(angle)+(east*np.sin(az)+north*np.cos(az))*np.sin(angle))
    r, c = int(np.floor((4000-y)/20-.5)), int(np.floor((x+32000)/20-.5))
    if r < 0 or c < 0 or r+1 >= 1500 or c+1 >= 1700:
        raise ValueError("Quality requested outside the sampled window")
    cells = {name:a[r:r+2,c:c+2].ravel().tolist() for name,a in windows.items()}
    return {"xyM":[float(x),float(y)],"windowRowColumn":[r,c],"offsetM":offset_m,"azDeg":az_deg,
            "spots":cells[COUNTS],"heightErrorM":cells[ERROR],"heightsM":cells[ADJUSTED]}


def adjusted_sample(raw):
    def sample(xyz):
        pos = direction_to_xy(xyz)
        r = (4000-pos[...,1])/20-.5
        c = (pos[...,0]+32000)/20-.5
        v = map_coordinates(raw,[np.atleast_1d(r),np.atleast_1d(c)],order=1,
                            output=np.float64,mode="constant",cval=np.nan,prefilter=False)
        return v[0] if xyz.ndim == 1 else v
    return sample


def matched_profile(site, near, far, refine):
    # All local sources extend across the full 11 km radius, including C2 ingress.
    # Keep identical distances in each run. Refine by halving both step sizes.
    inner = np.arange(10/refine,SITE_RADIUS_M+1,10/refine)
    outer = np.arange(11010.,300001.,30/refine)
    distances = np.r_[inner,outer]

    def sample(xyz):
        if xyz.ndim == 1:
            return near(xyz)
        return np.r_[near(xyz[:len(inner)]),far(xyz[len(inner):])]

    return trace(sample,site["lat"],site["lon"],HEIGHT,STEP,300000.,distances_m=distances)


def main(directory, output, include_adjusted):
    pins = REF["kernelSha256"]
    for name, expected in pins.items():
        if sha(directory/name) != expected:
            raise ValueError("Kernel hash mismatch "+name)
        spice.furnsh(str(directory/name))
    if sha(directory/"ephem.bin") != REF["ephemSha256"]:
        raise ValueError("Sky table hash mismatch")
    table = np.fromfile(directory/"ephem.bin",dtype="<f4").reshape(-1,8)[:,:4].astype(float)
    if table.shape != (REF["hours"]+1,4):
        raise ValueError("Unexpected sky table dimensions")
    bodies, identities = {}, {}
    for key, product in PDS.items():
        img = directory/(product+".IMG")
        label = img.with_suffix(".LBL")
        bodies[key] = read_native(img,label).sample
        identities.update({p.name:sha(p) for p in (img,label)})
    pinned = json.loads((HERE / "comparison.json").read_text())["inputSha256"]
    if not identities.items() <= pinned.items():
        raise ValueError("PDS image or label digest mismatch")
    if include_adjusted:
        windows = {name:window(directory,name,identities) for name in (ADJUSTED,ERROR,COUNTS)}
        bodies["PGDA20"] = adjusted_sample(windows[ADJUSTED])
        path = directory / WIDE
        identities[WIDE] = sha(path)
        if identities[WIDE] != "82030dcbdd7c4bb0c7d858e9b4b293b9f2cda5a543ba31ec0f42784bd6beee5a":
            raise ValueError("80 m reference hash mismatch")
        with rasterio.open(path) as ds:
            assert tuple(ds.transform)[:6] == (80., 0., -304000., 0., -80., 304000.)
            wide = PolarRaster(ds.read(1),pixel_m=80,scale_m=1)
        def outer(xyz):
            values = wide.sample(xyz)
            missing = ~np.isfinite(values)
            if np.any(missing):
                values[missing] = bodies["PDS60"](xyz[missing])
            return values
        bodies["PGDA80"] = wide.sample
    results = {"scope":"Fixed-coordinate terrain sensitivity and a matched site-ephemeris check. No coverage certification.",
               "hours":REF["hours"],"stepDeg":STEP,"nearLimitM":SITE_RADIUS_M,"heightM":HEIGHT,
               "inputSha256":identities,"tableSha256":REF["ephemSha256"],
               "skylineFileSha256":sha(directory/"browser.json"),"sites":[]}
    profiles = json.loads((directory/"browser.json").read_text())
    for site, ref in zip(profiles, REF["rows"][:2],strict=True):
        assert (site["lat"],site["lon"]) == (ref["lat"],ref["lon"])
        item = {"name":site["name"],"lat":site["lat"],"lon":site["lon"],"published":ref["published"]}
        results["sites"].append(item)
        item["browser"] = summarize(site,site,table,ref,True)
        item["browser"]["localPatches"] = site["patches"]
        if include_adjusted:
            patch = site["nativePatch"]
            np.testing.assert_allclose(patch["groundM"],bodies["PGDA20"](basis(site)[2]),rtol=0,atol=1e-8)
            trial = summarize(site,patch,table,ref)
            start = int((datetime.fromisoformat(ref["longestDarkStartUtc"])-START).total_seconds()/3600)
            trial["siteCheck"] = site_check(table,basis(site),patch["groundM"],patch["horizonDeg"],
                                            start,start+int(ref["modeled"][2]))
            trial["level"] = patch["level"]
            item["browserNativePatch"] = trial
            item["browserNativePatchNeighbours"] = site["neighbours"]
            item["adjusted20Stencils"] = {"observer":quality(site,windows)}
            if site["name"].endswith("C2"):
                # PGDA20 stencils where the coarser browser terrain set the skyline.
                for name,knot in [("oct19Near",item["browser"]["oct19Probe"]["knots"][1]),
                                  ("oct12Ingress",item["browser"]["contactKnots"][1])]:
                    item["adjusted20Stencils"][name] = quality(site,windows,knot["rangeKm"]*1000,knot["azDeg"])
        print(site["name"],item["browser"]["siteCheck"],flush=True)
        for key, near in bodies.items():
            for refine in (1,2):
                label = key + ("Refined" if refine==2 else "")
                far = outer if key.startswith("PGDA") else bodies["PDS60"]
                profile = matched_profile(site,near,far,refine)
                row = summarize(site,profile,table,ref)
                item[label] = row
                print(label,row["groundM"],row["longestEvents"][0],row["inRun44Gap"],flush=True)
    output.write_text(json.dumps(results,indent=2,allow_nan=False)+"\n")
    spice.kclear()


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("directory",type=Path)
    parser.add_argument("output",type=Path)
    parser.add_argument("--adjusted",action="store_true")
    args = parser.parse_args()
    main(args.directory,args.output,args.adjusted)
