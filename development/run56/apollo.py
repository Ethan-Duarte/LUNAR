"""Derive Apollo 11 camera-station candidates. Standard library only.
Run with the original LROC APOLLO_11.ZIP and a path for the output JSON.
These are relative map positions, not recovered look vectors or camera heights.
"""
from pathlib import Path
import hashlib, json, math, struct, sys, zipfile
PDS='https://pds.lroc.im-ldi.com/data/LRO-L-LROC-5-RDR-V1.0/LROLRC_2001/EXTRAS/SHAPEFILE/APOLLO_11/APOLLO_11.ZIP'
digest='b1f63da2a1764cb17d99c73206f3448a7cb8d36d70323563a80c200ec852f767'
radius=1737400
def read(z,key):
    db=z.read(key+'.DBF')
    shape=z.read(key+'.SHP')
    wkt=z.read(key+'.PRJ').decode()
    for part in ['"Central_Meridian",180.0','"Standard_Parallel_1",1.0','"False_Easting",0.0','"False_Northing",0.0','1737400.0,0.0','"Meter",1.0']:
        if part not in wkt:raise ValueError('Unexpected projection')
    n,h,r=struct.unpack_from('<IHH',db,4)
    if struct.unpack_from('<i',shape,32)[0]!=1 or len(shape)!=100+28*n:raise ValueError('Expected point records')
    fields=[(db[k:k+11].rstrip(b'\0').decode(),db[k+16]) for k in range(32,h-1,32)]
    for i in range(n):
        j=h+r*i
        if db[j]!=32:raise ValueError('Deleted row')
        j+=1
        row={}
        for name,width in fields:
            row[name]=db[j:j+width].strip().decode('cp1252')
            j+=width
        kind,x,y=struct.unpack_from('<i2d',shape,108+i*28)
        if kind!=1:raise ValueError('Unexpected shape')
        lat=math.degrees(y/radius)
        lon=180+math.degrees(x/(radius*math.cos(math.radians(1))))
        if not (.31<lat<1.24 and 23.37<lon<23.51):raise ValueError('Outside Apollo 11 DTM')
        yield {**row,'x_m':x,'y_m':y,'lat_N':lat,'lon_E':lon}

def audit(path):
    if hashlib.sha256(path.read_bytes()).hexdigest()!=digest:raise ValueError('Unreviewed mapping release')
    with zipfile.ZipFile(path) as z:
        equipment=list(read(z,'APOLLO_11_EQUIPMENT'))
        cameras=list(read(z,'APOLLO_11-1_HBLADS'))
    return dict(url=PDS,sha256=digest,projection='Equirectangular Moon, standard parallel 1 N, central meridian 180 E, radius 1737400 m',equipment=equipment,camera_groups=cameras)

if __name__=='__main__':
    result=audit(Path(sys.argv[1]))
    Path(sys.argv[2]).write_text(json.dumps(result,indent=2)+'\n')
