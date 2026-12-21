"""Local-only LDEM_256 terrain preview, verification and optional file export."""
from __future__ import annotations

import argparse
import functools
import hashlib
import io
import json
import re
import shutil
import sys
import tempfile
import threading
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

if __package__:
    from . import pyramid as dem
else:
    import pyramid as dem


def make_server(grid, site, port=0):
    """Serve one built frontend and computed tiles. No arbitrary data file requests."""
    site = Path(site).resolve()
    if not (site / "index.html").is_file():
        raise ValueError("Choose the built site directory containing index.html")
    if any(path.resolve().is_relative_to(site) for path, _ in grid.files.values()):
        raise ValueError("Keep raw IMG files outside the site directory")
    available = threading.BoundedSemaphore(2)
    skyline = threading.BoundedSemaphore(1)
    read = functools.lru_cache(maxsize=96)(grid.tile)
    manifest = json.dumps(grid.manifest()).encode("utf8")

    class Handler(SimpleHTTPRequestHandler):
        def __init__(self, *args):
            super().__init__(*args, directory=str(site))

        def guess_type(self, path):
            # Windows' registry may map .js files to text/plain.
            types = {".js": "text/javascript", ".mjs": "text/javascript",
                     ".css": "text/css", ".wasm": "application/wasm",
                     ".json": "application/json"}
            return types.get(Path(path).suffix.lower()) or super().guess_type(path)

        def list_directory(self, path):
            return self.send_error(404)

        def send_head(self):
            if self.headers.get("Host", "").split(":")[0].lower() not in ("127.0.0.1", "localhost"):
                return self.send_error(403)
            request = urlsplit(self.path)
            path = request.path
            if not path.startswith("/lola/"):
                if not Path(self.translate_path(self.path)).resolve().is_relative_to(site):
                    return self.send_error(403)
                return super().send_head()
            try:
                grid.unchanged()
            except (ValueError, OSError):
                return self.send_error(503, "Source unavailable or changed. Restart and verify.")
            if path == "/lola/manifest.json":
                data, mime = manifest, "application/json"
            elif path == "/lola/horizon.json":
                if self.command != "GET":
                    return self.send_error(405)
                try:
                    query = parse_qs(request.query, strict_parsing=True, max_num_fields=3)
                    lat, lon, mast = (float(query[key][0]) for key in ("lat", "lon", "mast"))
                    if not (-90 <= lat <= 90 and -360 <= lon <= 360 and 0 <= mast <= 1000):
                        raise ValueError
                except (ValueError, KeyError):
                    return self.send_error(400, "Expected lat (-90..90), lon (-360..360 east), mast (0..1000 m)")
                try:
                    if __package__:
                        from .native_skyline import calculate
                    else:
                        from native_skyline import calculate
                    with skyline:
                        result = calculate(grid, lat, lon, mast)
                        grid.unchanged()
                    data, mime = json.dumps(result, allow_nan=False).encode("utf8"), "application/json"
                except ValueError:
                    return self.send_error(400, "Unsupported horizon request")
                except (OSError, ImportError):
                    return self.send_error(503, "Local horizon unavailable")
            else:
                fields = re.fullmatch(r"/lola/(32|64|128|256)/([0-9]{1,3})/([0-9]{1,3})\.bin", path)
                if not fields:
                    return self.send_error(404)
                p, x, y = map(int, fields.groups())
                nx, ny = dem.tile_shape(p)
                if x >= nx or y >= ny:
                    return self.send_error(404)
                try:
                    with available:
                        data = read(p, x, y)
                except (ValueError, OSError):
                    return self.send_error(503, "Tile unavailable. Restart and verify.")
                mime = "application/octet-stream"
            self.send_response(200)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            return io.BytesIO(data)

    return ThreadingHTTPServer(("127.0.0.1", port), Handler)


def export(grid, out, center=None, radius=0):
    """Build a fresh static lola directory. Leaves any earlier export intact."""
    out = Path(out).resolve()
    if out.exists():
        raise ValueError(f"{out} already exists. Choose a new export path.")
    todo = [(p, x, y) for p in dem.LEVELS for x, y in dem.selected(p, center, radius)]
    size = len(todo) * dem.BYTES
    print(f"{len(todo):,} tiles ({size:,} raw bytes) in {out}", flush=True)
    out.parent.mkdir(parents=True, exist_ok=True)
    if shutil.disk_usage(out.parent).free < size + len(todo)*4096:
        raise ValueError("Insufficient free space for selected tiles. Try the on-demand server.")
    manifest = grid.manifest()
    manifest["tiles"] = {}
    with tempfile.TemporaryDirectory(dir=out.parent, prefix=".lola-") as folder:
        tmp = Path(folder)
        for k, (ppd, x, y) in enumerate(todo, start=1):
            name = f"{ppd}/{x}/{y}"
            data = grid.tile(ppd, x, y)
            dst = tmp / f"{name}.bin"
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_bytes(data)
            manifest["tiles"][name] = hashlib.sha256(data).hexdigest()
            if k % 500 == 0:
                print(f"{k:,} / {len(todo):,}", flush=True)
        grid.unchanged()
        (tmp / "manifest.json").write_text(json.dumps(manifest, indent=2)+"\n", encoding="utf8")
        if out.exists():
            raise ValueError("Export destination appeared during conversion. Choose a fresh path.")
        tmp.rename(out)
    return manifest


def cli():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(required=True, dest="command")
    check = commands.add_parser("check", help="Verify IMG files and terrain registration")
    serve = commands.add_parser("serve", help="Run LUNAR with lazy local tiles at /?lola=1")
    static = commands.add_parser("export", help="Export a portable static tile directory")
    for action in (serve, check, static):
        action.add_argument("--data", type=Path, required=True, help="Science root or directory of four IMG files")
        if action != static:
            action.add_argument("--quick-check", action="store_true",
                                help="Check labels, receipt, byte counts and controls only. Skip IMG hashing.")
    check.add_argument("--report", type=Path, help="New JSON output file")
    serve.add_argument("--site", type=Path, required=True, help="Built frontend directory")
    serve.add_argument("--open", action="store_true", help="Open browser")
    serve.add_argument("--port", type=int, default=0, help="Local port, 0 chooses an unused port")
    static.add_argument("--out", required=True, type=Path, help="New destination, e.g. my-site/lola")
    area = static.add_mutually_exclusive_group(required=True)
    area.add_argument("--global", action="store_true", dest="full")
    area.add_argument("--center", type=float, nargs=2, metavar=("LAT", "LON_E"))
    static.add_argument("--radius", type=float, help="Box half-width in degrees, default 2")
    args = parser.parse_args()
    if args.command == "serve" and not 0 <= args.port <= 65535:
        parser.error("Port outside 0..65535")
    if args.command == "export":
        if args.radius is not None and (args.full or not 0 <= args.radius <= 180):
            parser.error("Use a radius in [0,180] only with --center")
        if args.radius is None:
            args.radius = 2
    quick = getattr(args, "quick_check", False)
    if quick:
        print("Quick check only. Image hashes will not be recomputed.", flush=True)
    grid = dem.Grid.open(args.data, quick)
    print(f"Passed {len(dem.CONTROLS)} native containing-cell controls.", flush=True)
    if args.command == "check":
        record = dict(grid.manifest(), controls=dem.CONTROLS,
                      adjacentTilePairs=dem.seam_check(grid), cornerSamples=dem.corner_check(grid))
        result = json.dumps(record, indent=2) + "\n"
        if args.report:
            with args.report.open("x", encoding="utf8") as f:
                f.write(result)
        print(result, end="")
    elif args.command == "serve":
        with make_server(grid, args.site, args.port) as server:
            url = f"http://127.0.0.1:{server.server_port}/?lola=1"
            print(f"Open {url}   (Ctrl+C stops the server)", flush=True)
            if args.open:
                webbrowser.open(url)
            server.serve_forever()
    else:
        export(grid, args.out, args.center, args.radius)
        print(f"Finished {args.out / 'manifest.json'}")


if __name__ == "__main__":
    try:
        cli()
    except KeyboardInterrupt:
        print("\nStopped.")
        sys.exit(130)
    except (ValueError, KeyError, TypeError, OSError, AttributeError) as exc:
        sys.exit(f"LOLA error. {exc}")
