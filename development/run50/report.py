"""Generate a standalone, offline comparison of the frozen and additional Earth samples."""
import json
from pathlib import Path
root=Path(__file__).resolve().parent
def load(f):return json.loads((root/f).read_text(encoding='utf-8'))
grid=load('earth/native_grid.json')
crop=load('earth/stack.json')
wac=load('../../frontend/src/lunar/run50.json')
rows=[]
for a,b in zip(grid['rows'],crop['rows'],strict=True):
    assert a['index']==b['index']==len(rows) and a['pixel']==b['pixel'] and a['reference']==b['reference']
    def item(d,k):
        r=d[k+'_20m']
        return [r['hours'],round(r['median_m'],1),r['near_hours']]
    rows.append([a['index'],*a['pixel'],a['reference'],item(a['app'],'2m'),item(b['browser'],'2m'),
                 item(b['browser'],'0m'),item(b['fine'],'2m')])
assert len(rows)==377
template=(root/'report_template.html').read_text(encoding='utf-8')
out=root.parents[1]/'docs/LUNAR-Validation-Run50.html'
out.write_text(template.replace('/*VALUES*/',json.dumps([rows,wac],separators=(',',':'),allow_nan=False).replace('<',r'\u003c')),encoding='utf-8')
