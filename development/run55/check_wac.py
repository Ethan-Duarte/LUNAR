"""Verify the actual packaged bytes and sample independent cell centers."""
from pathlib import Path
import sys,json,hashlib
import numpy as np
from PIL import Image
root=Path(__file__).resolve().parents[2]
sys.path.insert(0,str(root))
from tools.lola_tiles.wac import prepare
source=prepare(Path(sys.argv[1]))
tiles=Path(sys.argv[2])
index=json.loads((tiles/'index.json').read_bytes())
assert len(index['tiles'])==1200
base=np.array(Image.open(root/'frontend/public/data/globe/moon_color_4k.jpg').convert('L'))
samples=[]
for key,(length,digest) in enumerate(index['tiles']):
    path=tiles/(str(key)+'.webp')
    assert path.stat().st_size==length and hashlib.sha256(path.read_bytes()).hexdigest()==digest
    photo=Image.open(path)
    assert photo.size==(1856,1856)
    y,x=divmod(key,60)
    im=np.asarray(photo.convert('L'))
    ix=np.array([0,53,490,907,1474,1823])
    Y,X=np.meshgrid(ix,ix)
    lat=60-y*6-(Y+.5)/304
    lon=6*x+(X+.5)/304
    raster=source[(4 if y>=10 else 0)+x//15]
    row=np.floor(((60 if y<10 else 0)-lat)*304).astype(int)
    col=np.floor((lon%90)*304).astype(int)
    ref=raster[row,col]
    wrong=raster[18239-row,col]
    old=base[((90-lat)*(2048/180)).astype(int),(((lon+180)%360)*4096/360).astype(int)]
    samples.append(np.stack((ref,im[Y+16,X+16],wrong,old),axis=-1).reshape(-1,4))
def evaluate(a):
    r,p,b,svs=np.array(a,dtype=float).reshape(-1,4).T
    err=abs(r-p)
    return dict(count=len(r),mean_absolute_DN=err.mean(),p95_absolute_DN=float(np.percentile(err,95)),flipped_mean_absolute_DN=abs(b-p).mean(),correlation=np.corrcoef(r,p)[0,1],base_correlation=np.corrcoef(svs,p)[0,1])
result={'all':evaluate(samples),'mare_6N_to_12N_30E_to_36E':evaluate(samples[485])}
assert result['all']['correlation']>.99 and result['all']['mean_absolute_DN']<4
print(json.dumps(result,indent=2))
