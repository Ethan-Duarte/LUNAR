"""Prepare the two compact tables behind LUNAR science / Validation & sources."""
from pathlib import Path
import json

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / "frontend/src/lunar/run50.json"
grid = json.loads((HERE/"earth/native_grid.json").read_text())
wac = json.loads((HERE/"optical/summary.json").read_text())
cases = [('Atlas · 2 m','app_2m_20m'),('60 m grid · 2 m','native_2m_20m'),('60 m grid · surface','native_0m_20m')]
# Store rounded display fields only. Source tables retain complete precision.
def stat(x):
    return {'rms':round(x['rms_pp'],4),'bias':round(x['bias_pp'],4),'pass':x['within_limits']}
rows = [{'label':label, **{g:stat(grid[g][key]) for g in ['frozen','additional']}} for label,key in cases]
frames = [{k:r[k] for k in ['utc','frame','source','group','filterNm','raw','visible','votes','agreement','darkNeighbors','darkBright','contrastClass']} for r in wac['frames']]
assert len(frames)==19 and all(len(r['visible'])==len(r['raw'])==25 for r in frames)
OUT.write_text(json.dumps(dict(rows=rows,november=wac['contrast']['totals']['november'],cutoff=wac['cutoff'],frames=frames),indent=1,allow_nan=False)+'\n')
