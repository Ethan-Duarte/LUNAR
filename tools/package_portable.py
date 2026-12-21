"""Build the double-clickable LUNAR viewer. Requires npm ci --prefix frontend."""
from pathlib import Path
import base64
import hashlib
import json
import re
import shutil
import subprocess
import tempfile
import zipfile

ROOT = Path(__file__).resolve().parents[1]
FRONTEND = ROOT / "frontend"
PUBLIC = FRONTEND / "public"
BUILD = FRONTEND / "portable-build"


def select_assets():
    # The same PNG, binary and JSON records back both portable and served modes.
    files = ["data/terrain/earth60-dem.bin", "data/terrain/earth60-map.bin",
             "data/terrain/earth60-sky.bin", "data/missions.json", "data/patches/patches.json",
             "data/ephem/ephem.json", "data/ephem/ephem.bin",
             "data/dsn/stations.json", "data/dsn/stations.bin",
             "data/terrain/sp_meta.json", "data/globe/globe.json",
             "lunar/data/manifest.json", "lunar/examples/spatial-before.json",
             "lunar/examples/spatial-after.json"]
    def read(path):
        return json.loads((PUBLIC / path).read_text(encoding="utf-8"))
    files.extend(f.relative_to(PUBLIC).as_posix() for f in
                 (PUBLIC/"data/ldem-examples").rglob("*") if f.suffix in (".bin",".json"))
    for patch in read("data/patches/patches.json")["patches"]:
        files.append("data/patches/" + patch["file"])
        if patch.get("outer"):
            files.append("data/patches/" + patch["outer"]["file"])
    for level in read("data/terrain/sp_meta.json")["levels"]:
        files.append("data/terrain/" + level["file"])
    files.extend(["data/terrain/sp_slope_L0.png", "data/terrain/sp_slope_L1.png"])
    globe = read("data/globe/globe.json")
    files.append("data/globe/" + globe["dem"]["file"])
    for site in read("lunar/data/manifest.json")["sites"]:
        files.append("lunar/" + site["file"])
    textures = ["data/globe/" + globe["files"]["color_4k"], "data/globe/earth_2k.jpg",
                "data/layers/sun_avg.png", "data/layers/earth_avg.png", "data/layers/psr.png"]
    return sorted(set(files)), textures


def pack(output):
    parts = output / "viewer"
    parts.mkdir()
    files, textures = select_assets()
    archive = {"parts": {}, "textures": {}}
    hashes = {}
    for index, key in enumerate(files + textures):
        source = PUBLIC / key
        if not source.resolve().is_relative_to(PUBLIC):
            raise ValueError(key)
        raw = source.read_bytes()
        hashes[key] = hashlib.sha256(raw).hexdigest()
        encoded = base64.b64encode(raw).decode("ascii")
        if key in textures:
            mime = "image/jpeg" if source.suffix == ".jpg" else "image/png"
            archive["textures"][key] = f"data:{mime};base64,{encoded}"
        else:
            filename = f"viewer/part-{index:03}.js"
            archive["parts"][key] = filename
            (output / filename).write_text(f'document.currentScript.payload="{encoded}";', encoding="ascii")
    (parts / "catalog.js").write_text("window.lunarArchive=" + json.dumps(archive), encoding="ascii")
    (parts / "inputs.json").write_text(json.dumps(hashes, indent=2), encoding="ascii")
    shutil.copy2(PUBLIC / "favicon.svg", output)
    for directory in ["lunar/history", "lunar/evidence"]:
        shutil.copytree(PUBLIC / directory, output / directory)
    for name in ["NOTICE", "LICENSE", "THIRD_PARTY_LICENSES.txt"]:
        shutil.copy2(ROOT / name, output / "lunar/evidence" / name)
    for license_file in (FRONTEND / "src/fonts").rglob("*.txt"):
        shutil.copy2(license_file, output / "lunar/evidence" / (license_file.parent.name + "-" + license_file.name))
    # Keep manufacturer and scientific credits readable even without the source archive.
    for area, name in [("catalog", "SOURCES.md"), ("terrain", "README.md"),
                       ("science", "README.md"), ("design", "REVIEW.md")]:
        shutil.copy2(ROOT / "development/rc1" / area / name,
                     output / "lunar/evidence" / (area + ".md"))
    import_files = ["data/globe/globe.json", "data/patches/patches.json",
                    "data/ephem/ephem.json", "data/terrain/sp_meta.json", "data/missions.json"]
    for key in import_files:
        shutil.copy2(PUBLIC / key, output / "lunar/evidence" / Path(key).name)
    # Inlining the one module avoids file:// cross-origin module restrictions.
    html = (BUILD / "index.html").read_text(encoding="utf-8")
    scripts = list((BUILD / "assets").glob("*.js"))
    css_files = list((BUILD / "assets").glob("*.css"))
    if len(scripts) != 1 or len(css_files) != 1:
        raise ValueError("Expected one JS and CSS bundle, including the inline planner worker")
    js = scripts[0].read_text(encoding="utf-8")
    css = css_files[0].read_text(encoding="utf-8")
    if re.search(r"</script", js, re.I):
        raise ValueError("Unsafe embedded script terminator")
    html, hits = re.subn(r'<script type="module"[^>]+src="[^"]+"></script>', "", html)
    if hits != 1:
        raise ValueError("Unexpected script tag")
    html, hits = re.subn(r'<link rel="stylesheet"[^>]+>', lambda _: "<style>" + css + "</style>", html)
    if hits != 1:
        raise ValueError("Unexpected stylesheet tag")
    boot = """<script data-lunar-archive src="./viewer/catalog.js"></script>
<script>
if (!window.lunarArchive) {
  document.getElementById('startup').textContent =
    'Extract the entire LUNAR ZIP, keep the viewer folder beside index.html and reopen index.html.';
}
</script>"""
    html = html.replace("</body>", boot + '\n<script type="module">' + js + "\n</script></body>")
    (output / "index.html").write_text(html, encoding="utf-8")
    shutil.copy2(ROOT / "development/rc1/START_HERE.txt", output)
    shutil.copytree(ROOT / "examples", output / "examples")
    shutil.copy2(ROOT/"docs/LUNAR-Validation-Run50.html", output)
    # The Python preview is optional. Offline archive reads remain independent of it.
    helpers = output / "tools/lola_tiles"
    helpers.mkdir(parents=True)
    for filename in ["lola.py","pyramid.py","products.json","corners.json","native_skyline.py"]:
        shutil.copy2(ROOT / "tools/lola_tiles" / filename, helpers)
    shutil.copy2(ROOT / "tools/launch_global.py", output / "tools")
    shutil.copy2(ROOT / "START_GLOBAL_LOLA.bat", output)


def main():
    subprocess.run([shutil.which("npm"), "run", "build", "--", "--mode", "portable"],
                   cwd=FRONTEND, check=True)
    with tempfile.TemporaryDirectory(dir=FRONTEND) as temporary:
        work = Path(temporary)
        output = work / "LUNAR"
        output.mkdir()
        pack(output)
        archive = work / "LUNAR-Portable.zip"
        with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=4) as z:
            for file in sorted(output.rglob("*")):
                if file.is_file():
                    z.write(file, file.relative_to(work))
        archive.replace(ROOT / archive.name)
        print("Ready:", ROOT / archive.name)


if __name__ == "__main__":
    main()
