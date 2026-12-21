"""Regenerate Run 54 north display rasters from the archived LOLA product.
From the repo root, python -m tools.lola_tiles.north DIRECTORY_WITH_IMG_AND_LBL
"""
from pathlib import Path
import hashlib,json,sys,zlib
import numpy as np
from .public_pack import pack_dn, unpack_dn

BASE="https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/polar/img/ldem_75n_120m."
SRC={"lbl":"58ff3ddda471f707bc7536f394554e39fa631d93643c5f230a39acf4ef1d0e20",
     "img":"75c4f50576e763761dbcc73638d1eb65a3c3c73a54127fc8b5e1672829cf7fb1"}
def generate(root,output):
    for ext,digest in SRC.items():
        path=root/("ldem_75n_120m."+ext)
        assert hashlib.sha256(path.read_bytes()).hexdigest()==digest, "Wrong PDS product"
    h=np.fromfile(root/"ldem_75n_120m.img",dtype="<i2").reshape(7624,7624)
    # Sample and line offsets 3811.5. North, centre meridian 0 east.
    a=h[3812-1536:3812+1536,3812-1536:3812+1536]
    assert a.min()>-24000 and a.max()<24000
    records={}
    for factor in (1,2,4,8,16):
        n=len(a)//factor
        d=np.rint(a.reshape(n,factor,n,factor).mean(axis=(1,3))).astype("<i2")
        name=f"north-{256//factor}.bin"
        data=pack_dn(d)
        assert np.array_equal(unpack_dn(data,n),d)
        (output/name).write_bytes(zlib.compress(data,6))
        records[str(256//factor)]=dict(name=name,side=n,pitch_m=120*factor,wire_sha256=hashlib.sha256(data).hexdigest())
    doc=dict(product="LDEM_75N_120M",version="2.1",date="2016-09-15",author="NASA GSFC / LRO LOLA Team, David E. Smith",
        label=BASE+"lbl",image=BASE+"img",sha256=SRC,halfWidthKm=184.32,referenceRadiusKm=1737.4,
        notes="North stereographic. Columns increase toward 90 E, rows toward 0 E. Cell centers, 0.5 m/DN. Display only.",
        levels=records)
    (output/"north.json").write_text(json.dumps(doc,indent=2)+"\n",encoding="utf8")
    print(records)
if __name__=="__main__":
    generate(Path(sys.argv[1]),Path(__file__).resolve().parents[2]/"frontend/public/data/globe")
