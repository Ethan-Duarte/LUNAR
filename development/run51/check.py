"""Compare the production JavaScript trace with direct NumPy access to each original raster."""
import json,subprocess,sys,hashlib
from pathlib import Path
import numpy as np
sys.path.insert(0,str(Path(__file__).resolve().parents[2]))
from tools.lola_tiles import native_skyline,pyramid

cases=[[15,180,2],[10,0,2],[0,360,0],[0.0001,-0.0001,5],
       [-89.4398,222.83,2],[85,40,2],[90,-180,2],[-90,10,1.5],
       [-30.123,-159.9,14],[41.22,63.00001,100],[16,91,2],[-89.999,0,2]]
if __name__=='__main__':
    grid=pyramid.Grid.open(sys.argv[1],quick=True)
    command=['node',str(Path(__file__).with_name('trace.mjs')),sys.argv[2],json.dumps(cases)]
    rows=[]
    with subprocess.Popen(command,stdout=subprocess.PIPE,text=True) as proc:
        for p in cases:
            line=proc.stdout.readline()
            if not line:raise RuntimeError('Missing browser calculation')
            js=json.loads(line)
            py=native_skyline.calculate(grid,*p)
            def delta(k):return float(np.abs(np.asarray(js[k])-py[k]).max())
            rec=dict(point=p,ground=js['hM'],heightErrorM=delta('hM'),maxAbsAngleDeg=delta('elevDeg'),
                     maxAbsRangeKm=delta('distKm'),rays=len(js['elevDeg']),bytes=js['bytes'],files=js['files'],
                     culled=js['source']['culled'],exact=js['source']['exactSamples'],
                     caps=js['polarCapSamples'],capDiff=delta('polarCapSamples'))
            print(rec,flush=True)
            rows.append(rec)
        if proc.wait():raise RuntimeError('JavaScript calculation failed')
    Path(sys.argv[3]).write_text(json.dumps(rows,indent=2)+'\n')
    if not all(r['rays']==720 and r['heightErrorM']<1e-7 and r['maxAbsAngleDeg']<1e-6
            and r['maxAbsRangeKm']<1e-6 and r['capDiff']==0 for r in rows):sys.exit('Check differences')
