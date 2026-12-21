"""Update or restore the prebuilt Run 51 viewer. This tool never writes terrain."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import sys
import tempfile

HERE = Path(__file__).resolve().parent
MANIFESTS = {"51": "__OLD_SHA__", "52": "__NEW_SHA__"}
INDEX = "4ae3bbe867cf34e1aac803484e8aa5c329d0d17bbc5af23f5e47910ac34fef10"


def digest(data):
    return hashlib.sha256(data).hexdigest()


def choose_folder():
    try:
        import tkinter as tk
        from tkinter import filedialog
        popup = tk.Tk()
        popup.withdraw()
        try:
            return filedialog.askdirectory(
                title="Choose the existing LUNAR folder containing 02-Preview.bat",
                parent=popup, mustexist=True)
        finally:
            popup.destroy()
    except Exception as exc:
        print("Folder picker unavailable.", exc)
        return input("Existing Run 51 folder > ").strip().strip('"')


def regular(path):
    if path.is_symlink() or getattr(path, 'is_junction', lambda: False)():
        raise ValueError(f"Unexpected link at {path}")
    return path


def install(path, data):
    if data is None:
        path.unlink()
        return
    temp = tempfile.NamedTemporaryFile(dir=path.parent, delete=False)
    try:
        with temp:
            temp.write(data)
        os.replace(temp.name, path)
    finally:
        Path(temp.name).unlink(missing_ok=True)


def upgrade(folder, restore=False):
    root = regular(Path(folder).absolute())
    if root.name.lower() in ('public-site', 'viewer'):
        root = root.parent
    if not (root/'02-Preview.bat').is_file() or not (root/'viewer-files.json').is_file():
        raise ValueError("Choose the EXTRACTED Run 51 folder with 02-Preview.bat.")
    site = regular(root/'public-site')
    folders = [regular(root/'viewer')]
    if site.exists():
        terrain = regular(site/'ldem256-v1')
        index = regular(terrain/'index.bin')
        if not index.is_file() or digest(index.read_bytes()) != INDEX:
            raise ValueError("Incomplete or different terrain. Verify Run 51 before updating.")
        folders.append(site)
    target = '51' if restore else '52'
    raw = {v: (HERE/v/'viewer-files.json').read_bytes() for v in MANIFESTS}
    for v in raw:
        if digest(raw[v]) != MANIFESTS[v]:
            raise ValueError("Wrong update contents. Re-extract the update ZIP.")
    releases = {k: json.loads(v) for k, v in raw.items()}
    manifest = regular(root/'viewer-files.json')
    original = manifest.read_bytes()
    if original not in raw.values():
        raise ValueError("Unrecognized viewer manifest. No changes made.")
    old, new = releases.values()
    delta = [k for k in old.keys() | new.keys() if old.get(k) != new.get(k)]
    dest = releases[target]
    # Install hashed chunks before the entry point, retire only known obsolete chunks.
    plan = []
    for base in folders:
        regular(base/'assets')
        for name in sorted(delta, key=lambda n: (n not in dest, n == 'index.html', n)):
            if name != 'index.html' and not (name.startswith('assets/') and name.endswith('.js')
                    and Path(name).parent == Path('assets')):
                raise ValueError(f"Unsupported update path {name}")
            p = regular(base/name)
            before = p.read_bytes() if p.exists() else None
            checksum = digest(before) if before is not None else None
            if checksum not in (old.get(name), new.get(name)):
                raise ValueError(f"Local changes or missing file at {p}. No changes made.")
            if checksum == dest.get(name):
                continue
            after = (HERE/target/name).read_bytes() if name in dest else None
            if after is not None and digest(after) != dest[name]:
                raise ValueError(f"Damaged update at {name}. Re-extract the ZIP.")
            plan.append((p, before, after))
    if original != raw[target]:
        plan.append((manifest, original, raw[target]))
    applied = []
    try:
        for path, before, after in plan:
            if (path.read_bytes() if path.exists() else None) != before:
                raise ValueError(f"File changed during update at {path}")
            install(path, after)
            applied.append((path, before))
            if (path.read_bytes() if path.exists() else None) != after:
                raise ValueError(f"Write verification failed at {path}")
    except Exception:
        for path, before in reversed(applied):
            install(path, before)
        raise
    print(f"Viewer Run {target} verified. {len(applied)} file changes. Terrain untouched.")
    print(root)
    print("Run 02-Preview.bat, then Ctrl+F5." if site.exists() else "Run 01-Prepare.bat first.")
    return len(applied)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', help="Existing folder containing 02-Preview.bat")
    parser.add_argument('--restore', action='store_true')
    args = parser.parse_args()
    try:
        folder = args.root or choose_folder()
        if not folder:
            sys.exit('Cancelled. No changes made.')
        upgrade(folder, args.restore)
    except Exception as exc:
        sys.exit(f"Stopped. {exc}")
