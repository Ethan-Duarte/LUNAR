"""Offline regression tests. No IMG downloads, no installed frontend required."""
import hashlib
from http.client import HTTPConnection
import json
from pathlib import Path
import struct
import sys
import tempfile
import threading
import types
import unittest
from unittest.mock import patch

import numpy as np

if __package__:
    from . import lola
else:
    import lola

dem = lola.dem


class Pattern(dem.Grid):
    """Procedural global raster. A jump at the outer edges catches wrong wrapping."""
    def __init__(self):
        super().__init__({}, "test-only")
        self.patches = []

    def window(self, hemi, side, row, col, height, width):
        j = np.arange(row, row+height, dtype=np.int32)[:, None] + hemi * dem.ROWS
        i = np.arange(col, col+width, dtype=np.int32)[None, :] + side * dem.COLS
        result = ((j*201 + i*29) % 65536 - 32768).astype(dem.DTYPE)
        for h, s, y, x, data in self.patches:
            dy, dx = y-row, x-col
            if (h, s) == (hemi, side) and 0 <= dy < height and 0 <= dx < width:
                part = result[dy:dy+len(data), dx:dx+len(data[0])]
                part[:] = np.asarray(data)[:part.shape[0], :part.shape[1]]
        return result


class RegisteredTiles(unittest.TestCase):
    def test_wrapping_and_poles(self):
        self.assertEqual(dem.position(0, 360, 256), (23040, 0))
        self.assertEqual(dem.position(-90, -.001, 256), (46079, 92159))
        self.assertEqual(dem.position(90, -720, 256), (0, 0))
        for args in [(91, 0, 256), (0, float("nan"), 256), (0, 0, 30)]:
            with self.assertRaises(ValueError):
                dem.position(*args)
        for args in [(256, -1, 0), (256, 360, 0), (32, 1, 23)]:
            with self.assertRaises(ValueError):
                Pattern().tile(*args)

    def test_extents(self):
        self.assertEqual(set(dem.selected(256, (0, -.5), .6)),
                         {(x, y) for x in [358, 359, 0] for y in [89, 90]})
        self.assertEqual(list(dem.selected(32, (-90, 0))), [(0, 22)])
        for p in dem.LEVELS:
            nx, ny = dem.tile_shape(p)
            self.assertEqual(len(set(dem.selected(p, (0, 0), 180))), nx*ny)
        self.assertEqual(sum(1 for p in dem.LEVELS for _ in dem.selected(p)), 86085)

    def test_independent_scalar_reference(self):
        grid = Pattern()
        for p in dem.LEVELS:
            nx, ny = dem.tile_shape(p)
            r = 256//p
            for x, y in ((0, 0), (nx//2, ny//2), (nx-1, ny-1), (7, 8)):
                data = grid.tile(p, x, y)
                self.assertEqual(len(data), 133128)
                for row in (0, 1, 128, 129, 256, 257):
                    for col in (0, 1, 2, 128, 256, 257):
                        a = max(0, min(y*256 + row-1, 180*p-1))*r
                        b = ((x*256 + col-1) % (360*p))*r
                        total = sum((j*201 + i*29) % 65536 - 32768
                                    for j in range(a, a+r) for i in range(b, b+r))
                        sample, = struct.unpack_from("<h", data, 2*(row*258 + col))
                        self.assertEqual(sample, round(total/r**2), (p, x, y, row, col))

    def test_rounding_ties(self):
        grid = Pattern()
        grid.patches.append((0, 0, 0, 0, [[0,1,1,2,-1,-2], [0,1,1,2,-1,-2]]))
        data = grid.tile(128, 0, 0)
        self.assertEqual(struct.unpack_from("<hhh", data, 2*259), (0, 2, -2))

    def test_corner_fixtures(self):
        controls = json.loads((dem.HERE / "corners.json").read_bytes())
        grid = Pattern()
        for prod in dem.PRODUCTS:
            patch = controls[prod["id"]]
            for name, row in [("top", 0), ("bottom", 23032)]:
                for part, col in [("left", 0), ("right", 46072)]:
                    grid.patches.append((1-prod["north"]//90, prod["west"]//180, row, col, patch[name][part]))
        self.assertEqual(dem.corner_check(grid), {"32": 16, "64": 64, "128": 256, "256": 1024})
        grid.patches[0][-1][0][0] = 18000
        with self.assertRaisesRegex(ValueError, "Corner mismatch"):
            dem.corner_check(grid)

    def test_reads_and_rejects_change(self):
        with tempfile.TemporaryDirectory() as td:
            file = Path(td)/"fragment.IMG"
            file.write_bytes(b"\0"*(2*dem.COLS) + struct.pack("<hh", -345, 2719) + b"\0"*(2*dem.COLS-4))
            pin = {"image_md5": hashlib.md5(file.read_bytes(), usedforsecurity=False).hexdigest(),
                   "image_sha256": hashlib.sha256(file.read_bytes()).hexdigest()}
            dem.authenticate(file, pin)
            g = dem.Grid({(0, 0): (file, dem.stamp(file))}, "test")
            self.assertEqual(g.window(0, 0, 1, 0, 1, 2).tolist(), [[-345, 2719]])
            file.write_bytes(b"bad")
            with self.assertRaisesRegex(ValueError, "changed"):
                g.unchanged()
            with self.assertRaisesRegex(ValueError, "mismatch"):
                dem.authenticate(file, pin)
            with self.assertRaisesRegex(ValueError, "Quick check"):
                dem.check_receipt(Path(td)/"receipt.json", True)

    def test_http_and_static_exports(self):
        grid = Pattern()
        with tempfile.TemporaryDirectory(prefix="Lunar with spaces ") as temp:
            site = Path(temp)
            (site / "index.html").write_bytes(b"index")
            out = site / "lola"
            manifest = lola.export(grid, out, center=(0, 0))
            self.assertEqual(len(manifest["tiles"]), 4)
            for name, digest in manifest["tiles"].items():
                self.assertEqual(hashlib.sha256((out / (name+".bin")).read_bytes()).hexdigest(), digest)
            with self.assertRaisesRegex(ValueError, "already exists"):
                lola.export(grid, out, center=(0, 0))
            with lola.make_server(grid, site) as server:
                def get(path, status=200, method="GET"):
                    con = HTTPConnection("127.0.0.1", server.server_port, timeout=5)
                    try:
                        con.request(method, path)
                        response = con.getresponse()
                        self.assertEqual(response.status, status, path)
                        return response.read()
                    finally:
                        con.close()

                thread = threading.Thread(target=server.serve_forever)
                thread.start()
                try:
                    self.assertEqual(get("/?lola=1"), b"index")
                    self.assertEqual(json.loads(get("/lola/manifest.json")), grid.manifest())
                    for name in manifest["tiles"]:
                        self.assertEqual(get("/lola/"+name+".bin"), (out / (name+".bin")).read_bytes())
                    self.assertEqual(get("/lola/32/0/0.bin", method="HEAD"), b"")
                    for wrong in ("32/0/23.bin", "32/0/-1.bin", "256/360/0.bin", "../index.html"):
                        get("/lola/" + wrong, 404)
                    path = "/lola/horizon.json?"
                    for args in ("lat=0&lon=1", "lat=1&lon=nan&mast=1", "lat=1&lon=0&mast=2&mast=3"):
                        get(path + args, 400)
                    module = (lola.__package__ + "." if lola.__package__ else "") + "native_skyline"
                    with patch.dict(sys.modules, {module: types.SimpleNamespace(calculate=lambda g, *a: list(a))}):
                        result = get(path+"lat=-89.4&lon=222.8&mast=2")
                        self.assertEqual(json.loads(result), [-89.4, 222.8, 2])
                finally:
                    server.shutdown()
                    thread.join()


if __name__ == "__main__":
    unittest.main()
