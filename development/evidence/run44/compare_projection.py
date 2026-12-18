"""Compare inverse/forward paths on the seven retained raster pixel controls."""
from pathlib import Path
import json
import math
import pyproj
from pyproj import CRS, Transformer

here=Path(__file__).parent
controls=json.loads((here.parent/'run06/registration-check.json').read_text())
sphere=CRS.from_proj4('+proj=longlat +R=1737400 +no_defs')
inverse=Transformer.from_crs(controls['crsWkt'],sphere,always_xy=True)
forward=Transformer.from_crs(sphere,controls['crsWkt'],always_xy=True)
rows=[]
for control in controls['rows']:
    x,y=control['gdalXYM']
    lon,lat=inverse.transform(x,y)
    analytic_lon=math.degrees(math.atan2(x,y))
    analytic_lat=math.degrees(2*math.atan2(math.hypot(x,y),2*1737400)-math.pi/2)
    def error(lon,lat):
        px,py=forward.transform(lon,lat)
        return max(abs(px-x),abs(py-y))
    rows.append(dict(row=control['row'],col=control['col'],gdalXYM=[x,y],
                     projInverseProjForwardM=error(lon,lat),
                     analyticInverseProjForwardM=error(analytic_lon,analytic_lat)))
receipt=dict(projVersion=pyproj.proj_version_str,originalToleranceM=1e-6,rows=rows,
             scope='Seven retained projected pixel centres, same independent forward transform. Numerical closure only; no new lunar control observations.')
(here/'projection-paths.json').write_text(json.dumps(receipt,indent=2)+'\n')
