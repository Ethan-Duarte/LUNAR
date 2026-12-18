"""Build the offline textures from NASA originals, with pinned input hashes."""
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
from urllib.request import urlopen

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
NASA_MOON = "https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/lroc_color_poles_4k.tif"
NASA_EARTH = ("https://assets.science.nasa.gov/content/dam/science/esd/eo/"
              "content-feature/bluemarble/images/land_ocean_ice_2048.jpg")
ORIGINALS = {
    "moon": (NASA_MOON, "918649a7f8ed2f1329b2cd95bb0d25483befdcb60ae1a66db681a637cc21344f", 4096),
    "earth": (NASA_EARTH, "d4dc80a6ef571939d0abe04a9bed3d3d1e6cd63e59514be1c5e43a6b069e6f1e", 2048),
}


def original(cache, url, digest, width):
    path = cache / url.rsplit("/", 1)[1]
    if path.exists():
        data = path.read_bytes()
    else:
        with urlopen(url, timeout=90) as response:
            data = response.read()
    if sha256(data).hexdigest() != digest:
        raise ValueError(f"Source checksum changed, check NASA product before updating {path.name}")
    with Image.open(BytesIO(data)) as image:
        if image.size != (width, width // 2):
            raise ValueError(f"Unexpected equirectangular dimensions for {path.name}")
        image.load()
    if not path.exists():
        path.write_bytes(data)
    return data


def main():
    cache = ROOT / "engine/data/direct_sources"
    cache.mkdir(parents=True, exist_ok=True)
    target = ROOT / "frontend/public/data/globe"
    records = []
    inputs = {name: original(cache, *spec) for name, spec in ORIGINALS.items()}
    for name, data in inputs.items():
        url, digest, _ = ORIGINALS[name]
        for width in ([4096, 2048] if name == "moon" else [2048]):
            if name == "earth":
                output = target / "earth_2k.jpg"
                output.write_bytes(data)
                processing = "Unmodified NASA JPEG. Static surface mosaic without synthetic clouds."
            else:
                output = target / f"moon_color_{width // 1024}k.jpg"
                with Image.open(BytesIO(data)) as image:
                    rgb = image.convert("RGB")
                    rgb = rgb.resize((width, width // 2), Image.Resampling.LANCZOS)
                    rgb.save(output, quality=94, subsampling=0)
                processing = "RGB, Lanczos resize, JPEG quality 94, no chroma subsampling"
            records.append(dict(file=output.name, source_url=url, source_sha256=digest,
                                output_sha256=sha256(output.read_bytes()).hexdigest(),
                                width=width, height=width // 2, processing=processing))
    metadata = json.loads((target / "globe.json").read_text())
    metadata["earth"].update(source_url=NASA_EARTH, note="NASA Blue Marble, 2002. Cloud-free composite. Earth map orientation is illustrative.")
    metadata["source_file"] = NASA_MOON
    metadata["generator"] = "tools/prepare_globe_images.py"
    (target / "globe.json").write_text(json.dumps(metadata, indent=2) + "\n")
    receipt = ROOT / "development/rc1/terrain/globe_images.json"
    receipt.parent.mkdir(parents=True, exist_ok=True)
    receipt.write_text(json.dumps(records, indent=2) + "\n")
    print("Rebuilt", len(records), "NASA image textures")


if __name__ == "__main__":
    main()
