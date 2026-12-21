"""Read the real project's TypeScript through HTTP. Independently decode raw PDS bytes."""
from __future__ import annotations

import argparse
from contextlib import ExitStack
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import math
from pathlib import Path
import struct
import subprocess
import sys
from tempfile import TemporaryDirectory
from threading import Thread

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[2] / "tools/lola_tiles"))
import lola
import pyramid as dem

SMALL = [(0, 0), (-.001, .001), (.001, -.001), (0, 360), (.0123, 359.8)]
POINTS = SMALL + [(0, 180), (.001, 180.001), (-.001, -180.001), (90, 0), (-90, 180),
                  (-89.999, -720), (89.999, 100), (45, -74), (-45, 90), (0, -180),
                  (-88, 270), (-86, 270), (-82, 270), (14.25, -86)]
POINTS += [(lat, lon) for _, lat, lon, _ in dem.CONTROLS if (lat, lon) not in SMALL]
POINTS += [(-1.222, 30.998)]


def reference(files, lat, lon, ppd):
    """Scalar bilinear interpolation using PDS byte offsets and the native source data."""
    factor = 256 // ppd

    def dn(j, i):
        y = min(max(j, 0), 180*ppd - 1) * factor
        x = (i % (360*ppd)) * factor
        hem = "00N_90N" if y < 23040 else "90S_00S"
        side = "000_180" if x < 46080 else "180_360"
        f = files[f"LDEM_256_{hem}_{side}"]
        first = (y % 23040)*92160 + 2*(x % 46080)
        total = 0
        for k in range(factor):
            f.seek(first + k*92160)
            total += sum(struct.unpack(f"<{factor}h", f.read(factor*2)))
        return round(total/factor**2)

    u, v = (lon % 360)*ppd - .5, (90-lat)*ppd - .5
    i, j = math.floor(u), math.floor(v)
    dx, dy = u-i, v-j
    return .5 * sum(dn(j+y, i+x) * w * h
                    for x,w in enumerate([1-dx, dx]) for y,h in enumerate([1-dy, dy]))


def check_view(server, files, coordinates, corruption_test=False):
    request = json.dumps(dict(root=f"http://127.0.0.1:{server.server_port}/", coordinates=coordinates))
    with server:
        thread = Thread(target=server.serve_forever)
        thread.start()
        try:
            p = subprocess.run(["node", str(HERE/"sample_view.mjs")], capture_output=True, timeout=90,
                               input=request, text=True)
        finally:
            server.shutdown()
            thread.join()
    if corruption_test:
        if p.returncode == 0 or "LOLA checksum failed" not in p.stderr:
            raise ValueError("Changed static tile did not trigger checksum failure")
        return True
    if p.returncode != 0:
        raise RuntimeError(p.stderr)
    result = json.loads(p.stdout)
    points = result.pop("samples")
    expected = [(lat,lon,level) for level in dem.LEVELS for lat,lon in coordinates]
    if [(r["lat"],r["lon"],r["ppd"]) for r in points] != expected:
        raise ValueError("Missing or unexpected frontend samples")
    errors = [abs(r["metres"]-reference(files, *xyz)) for r, xyz in zip(points, expected)]
    result.update(count=len(points), coordinates=coordinates, maxAbsErrorMetres=max(errors),
                  centreAbsErrorMetres=abs(result["centre"]-reference(files, 0, 0, 256)))
    if max(errors) > 1e-7 or result["centreAbsErrorMetres"] > 1e-3:
        raise ValueError(f"Unexpected sample offset. {result}")
    return result


def run(grid):
    with TemporaryDirectory(prefix="LUNAR check ") as directory, ExitStack() as stack:
        site = Path(directory)
        (site/"index.html").write_text("LOLA test", encoding="utf8")
        files = {path.stem:stack.enter_context(path.open("rb")) for path, _ in grid.files.values()}
        local = check_view(lola.make_server(grid, site), files, POINTS)
        out = site/"lola"
        static = lola.export(grid, out, center=(0, 0), radius=.6)
        def serve():
            return ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(SimpleHTTPRequestHandler, directory=directory))
        subset = check_view(serve(), files, SMALL)
        tile = out / "256/0/90.bin"
        with tile.open("r+b") as stream:
            first = stream.read(1)
            stream.seek(0)
            stream.write(bytes([first[0] ^ 1]))
        rejected = check_view(serve(), files, SMALL, corruption_test=True)
        return dict(dynamic=local, static=subset, staticTileCount=len(static["tiles"]),
                    rejectedDamagedTile=rejected)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data", required=True, type=Path)
    parser.add_argument("--report", type=Path, required=True)
    args = parser.parse_args()
    source = dem.Grid.open(args.data)
    evidence = dict(source.manifest(), controls=dem.CONTROLS, adjacentTilePairs=dem.seam_check(source),
                    cornerSamples=dem.corner_check(source), frontend=run(source))
    source.unchanged()
    with args.report.open("x", encoding="utf8") as f:
        json.dump(evidence, f, indent=2)
        f.write("\n")
    print("All terrain checks passed.")
