"""Check the released ZIP against the current input data. Run from a restored checkout."""
from base64 import b64decode
from hashlib import sha256
from pathlib import Path
import json
import zipfile
from package_portable import PUBLIC, ROOT, select_assets

def main():
    archive=ROOT/"LUNAR-Portable.zip"
    with zipfile.ZipFile(archive) as z:
        def read(key):
            return z.read("LUNAR/"+key)
        if z.testzip() is not None or len(z.namelist())!=len(set(z.namelist())):
            raise ValueError("ZIP integrity error")
        header="window.lunarArchive="
        raw=read("viewer/catalog.js").decode("ascii")
        if not raw.startswith(header):
            raise ValueError("Catalog header")
        catalog=json.loads(raw[len(header):])
        inputs=json.loads(read("viewer/inputs.json"))
        parts,textures=select_assets()
        if (set(parts)!=set(catalog["parts"]) or set(textures)!=set(catalog["textures"])
                or set(parts+textures)!=set(inputs)):
            raise ValueError("Catalog coverage")
        for key,digest in inputs.items():
            if key in catalog["parts"]:
                payload=read(catalog["parts"][key]).decode("ascii")
                data=payload.split('"')[1]
            else:
                data=catalog["textures"][key].split(",",1)[1]
            if (sha256(b64decode(data,validate=True)).hexdigest()!=digest or
                    sha256((PUBLIC/key).read_bytes()).hexdigest()!=digest):
                raise ValueError(key)
        for name in ("index.html","START_HERE.txt","lunar/evidence/NOTICE"):
            if not read(name):
                raise ValueError(name)
        print(f"PASS {len(z.namelist())} ZIP entries, {len(inputs)} decoded input hashes match.")
    print(archive.name,archive.stat().st_size,sha256(archive.read_bytes()).hexdigest())

if __name__=="__main__":
    main()
