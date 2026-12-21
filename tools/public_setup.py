"""Prepare and rehearse the static LUNAR site. Never uploads or changes the raw data."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from functools import partial
import hashlib
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import shutil
import sys
from urllib.parse import urlsplit
from urllib.request import urlopen, Request
import webbrowser
import zlib

from lola_tiles import public_pack as pack, display_pack as display
from launch_global import pick

ROOT = Path(__file__).resolve().parents[1]
V = pack.VERSION
D = display.VERSION
PIN = json.loads(pack.PIN.read_bytes())["sha256"]
INDEX_SIZE = 16 + 32*(pack.NATIVE + pack.GROUPS)
MAX = 25 * 1024**2
HEADERS = (f"/{V}/*\n  Access-Control-Allow-Origin: *\n"
           "  Cache-Control: public, max-age=31536000, immutable\n"
           "  X-Content-Type-Options: nosniff\n").encode()
W = "wac-v1"
WAC_INDEX = "6ea819e4ea19ff78fb182b1a69eea006d80e2f50133ae1b31d025d61c52bcd07"
HEADERS += HEADERS.replace(V.encode(),D.encode()) + HEADERS.replace(V.encode(),W.encode())


def images(path):
    manifest=path/W/"index.json"
    if not manifest.is_file() or sha(manifest.read_bytes())!=WAC_INDEX:
        raise ValueError("Install the complete Run 57 wac-v1 directory. See PUBLIC_LOLA.md.")
    for i,(length,digest) in enumerate(json.loads(manifest.read_bytes())["tiles"]):
        tile=path/W/(str(i)+".webp")
        if tile.stat().st_size!=length or sha(tile.read_bytes())!=digest:
            raise ValueError(f"Wrong WAC tile {i}. Re-extract the viewer.")


def sha(data):
    return hashlib.sha256(data).hexdigest()


def reject_link(path):
    if path.is_symlink() or (hasattr(path, "is_junction") and path.is_junction()):
        raise ValueError(f"Unexpected link or junction at {path}")


def viewer():
    prebuilt = ROOT/"viewer"
    directory = prebuilt if prebuilt.exists() else ROOT/"frontend/dist"
    if b'name="lunar-release" content="57"' not in (directory/"index.html").read_bytes():
        raise ValueError("Expected the Run 57 viewer. Check the extracted folder or rebuild.")
    images(directory)
    if prebuilt.exists():
        listed = json.loads((ROOT/"viewer-files.json").read_bytes())
        if not {"index.html", "_headers", "lunar-global.json"} <= set(listed):
            raise ValueError("Incomplete viewer list")
        for key, digest in listed.items():
            p = prebuilt/key
            if not p.resolve().is_relative_to(prebuilt.resolve()) or sha(p.read_bytes()) != digest:
                raise ValueError(f"Re-extract the original ZIP. Viewer mismatch at {key}")
            yield key, p
    else:
        dist = ROOT/"frontend/dist"
        import re
        if not any(re.search(rb'\([\x60"]self[\x60"],new URL\(window.location.href\)', js.read_bytes())
                   for js in (dist/"assets").glob("index-*.js")):
            raise ValueError("Build the static frontend with VITE_LUNAR_TERRAIN=self first. See PUBLIC_LOLA.md.")
        for path in dist.rglob("*"):
            reject_link(path)
            if path.is_file():
                yield path.relative_to(dist).as_posix(), path
        for n in ("LICENSE", "NOTICE", "THIRD_PARTY_LICENSES.txt"):
            yield "credits/"+n, ROOT/n
        yield "credits/LOLA.json", pack.PIN.with_name("products.json")
        yield "_headers", HEADERS
        yield "404.html", b'<!doctype html><title>LUNAR</title><a href="/">Return to the Moon</a>'
        yield "lunar-global.json", pack.PIN


def content(v):
    return v if isinstance(v, bytes) else v.read_bytes()


def examine(site, assets, *, incomplete=False):
    """Use an allowlist for the entire upload folder including partial files."""
    reject_link(site)
    allowed = set(assets) | {V+"/"+k for k in pack.expected_paths()}
    allowed.update(D+"/"+k for k in display.expected_paths())
    if incomplete:
        allowed.update({V+"/"+k[:-4]+".part" for k in pack.expected_paths() if '/' in k})
    files, size, largest = set(), 0, 0
    for p in site.rglob("*"):
        reject_link(p)
        if p.is_dir():
            continue
        k = p.relative_to(site).as_posix()
        if not p.is_file() or p.stat().st_nlink>1 or k not in allowed:
            raise ValueError(f"Unexpected file {k}. Keep private files outside public-site.")
        length = p.stat().st_size
        if length > MAX:
            raise ValueError(f"File exceeds the Pages limit at {k}")
        files.add(k)
        largest = max(length, largest)
        size += length
    if not incomplete:
        if files != allowed:
            raise ValueError(f"Incomplete site. Run prepare. Missing {min(allowed-files)}")
        if len(files)>20000:
            raise ValueError("More than 20,000 files")
        for k, v in assets.items():
            if (site/k).read_bytes() != content(v):
                raise ValueError(f"Wrong viewer file {k}. Run prepare.")
    return dict(files=len(files), bytes=size, largest=largest)


def index_ok(data):
    if len(data) != INDEX_SIZE or sha(data) != PIN:
        raise ValueError("Wrong terrain index. Do not publish.")
    return data


def verify_block(data, directory, k, index):
    small = directory == "b"
    expected = 102400 if small else 2*pack.SIDE**2
    offset = 16 + (k+(pack.NATIVE if small else 0))*32
    if len(data)>600000:
        raise ValueError(f"Oversize block {directory}/{k}")
    stream = zlib.decompressobj()
    decoded = stream.decompress(data, expected+1)
    if (not stream.eof or stream.unused_data or len(decoded)!=expected
            or hashlib.sha256(decoded).digest()!=index[offset:offset+32]):
        raise ValueError(f"Invalid terrain block {directory}/{k}. Run prepare.")
    return decoded


def verify_regions(data, index):
    def check(name):
        d, n = name.split("/")
        verify_block((data/name).read_bytes(), d, int(n[:-4]), index)
    print("Checking all 16,848 compressed files against the pinned index...", flush=True)
    with ThreadPoolExecutor(4) as workers:
        for i, _ in enumerate(workers.map(check, sorted(pack.expected_paths()-{"index.bin"})), 1):
            if i%4000==0:
                print(f"Verified {i:,} regions", flush=True)


def audit(site, assets, full=True):
    summary = examine(site, assets)
    data = site/V
    index = index_ok((data/"index.bin").read_bytes())
    if full:
        verify_regions(data, index)
    display.verify(site/D, full)
    print(json.dumps(summary))
    print("Verified public site." if full else "Viewer, file list and index checked.")
    return summary


def prepare(site, source, threads, assets):
    reject_link(site)
    if site.exists() and not site.is_dir():
        raise ValueError("Choose a dedicated output folder")
    site.mkdir(exist_ok=True, parents=True)
    previous = examine(site, assets, incomplete=True)
    if shutil.disk_usage(site).free + previous["bytes"] < 5_000_000_000:
        raise ValueError("Allow 5 GB free on the output drive for the site")
    data = site/V
    checked = False
    if (data/"index.bin").exists() and not any(data.rglob("*.part")):
        try:
            verify_regions(data, index_ok((data/"index.bin").read_bytes()))
        except (OSError, ValueError, zlib.error):
            print("Existing pack needs repair. Rechecking the original four quadrants.")
        else:
            checked = True
    if not checked:
        selected = source or pick()
        if not selected:
            raise ValueError("No folder selected. No release built.")
        grid = pack.dem.Grid.open(selected)
        print("Confirmed all four LDEM_256 quadrants. Keep this window open.", flush=True)
        pack.render(grid, data, threads, True)
    display.build(site,threads)
    for k, v in assets.items():
        (site/k).parent.mkdir(exist_ok=True, parents=True)
        (site/k).write_bytes(content(v))
    return audit(site, assets, full=not checked)


class Preview(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript",
                      ".mjs": "text/javascript", ".bin": "application/octet-stream"}

    def end_headers(self):
        self.send_header("X-Lunar-Release","57")
        if self.path.split("?")[0] in ("/","/index.html"):
            self.send_header("Cache-Control","no-store")
        if self.path.startswith(("/"+V+"/", "/"+D+"/", "/"+W+"/")):
            self.send_header("Access-Control-Allow-Origin", "*")
        super().end_headers()

    def list_directory(self, path):
        self.send_error(404)


def check_url(base):
    base = base.strip().removesuffix("?run=57").rstrip("/")
    parsed = urlsplit(base)
    if (not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment
            or not (parsed.scheme == "https" or
                    (parsed.scheme == "http" and parsed.hostname in ("127.0.0.1","localhost")))):
        raise ValueError("Enter the HTTPS address of the public site")
    def download(path, limit, cors=False):
        addr = base + "/" + path
        req = Request(addr, headers={"Origin": "https://ethan-duarte.github.io", "User-Agent":"LUNAR/57"})
        with urlopen(req,timeout=45) as res:
            if res.status!=200 or res.url!=addr:
                raise ValueError("Use the final production site URL with no redirects")
            if cors and res.headers.get("Access-Control-Allow-Origin") != "*":
                raise ValueError("Missing cross-origin header. Include the generated _headers file.")
            return res.read(limit+1)
    if b'name="lunar-release" content="57"' not in download("",100000):
        raise ValueError("Run 57 home page missing or out of date")
    if json.loads(download("lunar-global.json",4096))["sha256"]!=PIN:
        raise ValueError("Different release")
    wac=download(W+"/index.json",100000,True)
    if sha(wac)!=WAC_INDEX:
        raise ValueError("Unexpected 643 nm imagery catalogue")
    for i in [0,485,1199]:
        n,h=json.loads(wac)["tiles"][i]
        if sha(download(f"{W}/{i}.webp",n,True))!=h:
            raise ValueError(f"Wrong WAC tile {i}")
    index = index_ok(download(V+"/index.bin",INDEX_SIZE,True))
    for d,k in (("g",6750),("b",270),("g",0),("g",16199)):
        wire = verify_block(download(f"{V}/{d}/{k}.bin",600000,True),d,k,index)
        if d=="g" and k==6750:
            m = float(pack.unpack_dn(wire)[256:258,0:2].mean())*0.5
            if m!=2375.5:
                raise ValueError(f"15 N 180 E verification failed with {m} m")
    pin = json.loads(display.PIN.read_bytes())
    meta = download(D+"/index.json", pin["bytes"], True)
    if sha(meta) != pin["sha256"]:
        raise ValueError("Different display release")
    expected = json.loads(meta)["hashes"]
    for band in display.BANDS:
        if band["top"] != 0:
            continue
        k = band["start"]
        name = f"{k}.bin"
        n = display.FILES[name]*display.SIZE
        stream = zlib.decompressobj()
        raw = stream.decompress(download(D+"/"+name,n+8192,True),n+1)
        if not stream.eof or stream.unused_data or len(raw)!=n or sha(raw)!=expected[k]:
            raise ValueError(f"Bad display level at {band['ppd']}")
    north = json.loads(download("data/globe/north.json",8192))
    for level in [16,32,64,128,256]:
        expected = north["levels"][str(level)]
        n = 2*(12*level)**2
        stream = zlib.decompressobj()
        raw = stream.decompress(download(f"data/globe/north-{level}.bin",n+8192),n+1)
        if not stream.eof or stream.unused_data or len(raw)!=n or sha(raw)!=expected["wire_sha256"]:
            raise ValueError(f"Bad north display grid at {level}")
    print("PASS. Run 57, three WAC tiles, five north grids, CORS, both indices, four display levels, three native blocks and one bounds block.")
    print("15 N, 180 E = 2375.5 m. Test the actual browser before sharing.")
    print(base+"/")


def upgrade(site, old, threads, assets):
    """Import only recognized terrain into a new kit. The original is read-only."""
    if not old:
        old = pick("Select your old public-site folder containing ldem256-v1")
    if not old:
        raise ValueError("No site selected.")
    root = Path(old).absolute()
    reject_link(root)
    if root.name==V:
        data = root
    elif (root/V).is_dir():
        data = root/V
    else:
        data = root/"public-site"/V
    reject_link(data.parent)
    reject_link(data)
    reject_link(site)
    if not data.is_dir():
        raise ValueError("Choose the previous public-site folder containing ldem256-v1.")
    if site.resolve().is_relative_to(data.parent.resolve()) or data.resolve().is_relative_to(site.resolve()):
        raise ValueError("Extract Run 57 outside the old site and use a separate output folder.")
    pack.check_names(data)
    for folder in ("g","b"):
        reject_link(data/folder)
    index = (data/"index.bin").read_bytes()
    index_ok(index)
    site.mkdir(exist_ok=True,parents=True)
    existing = examine(site,assets,incomplete=True)
    if shutil.disk_usage(site).free + existing["bytes"] < 5_000_000_000:
        raise ValueError("Allow 5 GB free for the separate site.")
    result = site/V
    result.mkdir(exist_ok=True)
    for folder in ("g","b"):
        (result/folder).mkdir(exist_ok=True)
    def copy(name):
        d,n = name.split("/")
        k = int(n[:-4])
        target = result/name
        if target.exists():
            try:
                verify_block(target.read_bytes(),d,k,index)
                return
            except (ValueError, zlib.error):
                pass
        p = data/name
        if p.stat().st_size>600000:
            raise ValueError("Oversize input "+name)
        blob = p.read_bytes()
        verify_block(blob,d,k,index)
        if target.exists() and target.stat().st_nlink>1:
            raise ValueError("Refusing a hard link")
        target.write_bytes(blob)
    print("Copying verified native LOLA into the new kit. The old site stays in place.",flush=True)
    with ThreadPoolExecutor(threads) as pool:
        for i,_ in enumerate(pool.map(copy,sorted(pack.expected_paths()-{"index.bin"})),1):
            if i%4000==0:
                print(f"Checked {i:,} blocks",flush=True)
    (result/"index.bin").write_bytes(index)
    # A Run 53 site may already have the pinned display cache. Only copy
    # allowlisted files. build() verifies them or rebuilds from native LOLA.
    old_levels = data.parent/D
    if old_levels.is_dir() and not old_levels.is_symlink():
        try:
            display.manifest(old_levels)
            print("Checking existing display levels.", flush=True)
            (site/D).mkdir(exist_ok=True)
            for name in sorted(display.expected_paths()):
                source = old_levels/name
                reject_link(source)
                limit = display.FILES.get(name,1)*display.SIZE+8192
                if source.stat().st_size>limit:
                    raise ValueError("Unrecognized display file")
                (site/D/name).write_bytes(source.read_bytes())
        except (ValueError, OSError, zlib.error):
            print("Existing display cache incomplete. Rebuilding from verified native data.")
    display.build(site,threads)
    for k,v in assets.items():
        (site/k).parent.mkdir(exist_ok=True,parents=True)
        (site/k).write_bytes(content(v))
    return audit(site,assets,full=True)


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("action",choices=["upgrade","prepare","verify","preview","check"])
    p.add_argument("url",nargs="?")
    p.add_argument("--from-site",type=Path)
    p.add_argument("--data")
    p.add_argument("--out",type=Path,default=ROOT/"public-site")
    p.add_argument("--threads",type=int,choices=range(1,9),default=3)
    p.add_argument("--port",type=int,default=8857)
    p.add_argument("--no-browser",action="store_true")
    a=p.parse_args()
    site=a.out.absolute()
    if a.action=="check":
        return check_url(a.url or input("Paste the public site URL > "))
    assets=dict(viewer())
    if a.action=="upgrade":
        upgrade(site,a.from_site,a.threads,assets)
        print("Ready. New public-site folder",site)
    elif a.action=="prepare":
        prepare(site,a.data,a.threads,assets)
        print("Ready. Only publish this folder:",site)
    elif a.action=="verify":
        audit(site,assets)
    else:
        audit(site,assets,full=False)
        with ThreadingHTTPServer(("127.0.0.1",a.port),partial(Preview,directory=str(site))) as http:
            url=f"http://127.0.0.1:{http.server_port}/?run=57"
            print(f"Run 57 local preview {url}  Press Ctrl+C to stop.",flush=True)
            if not a.no_browser:
                webbrowser.open(url)
            http.serve_forever()


if __name__=="__main__":
    try:
        main()
    except KeyboardInterrupt:
        sys.exit("Stopped.")
    except Exception as e:
        sys.exit(f"Stopped. {e}")
