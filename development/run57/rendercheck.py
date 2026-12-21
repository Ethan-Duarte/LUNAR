"""Check the final browser composite on the held-out skyline columns.
Supply the screenshot directory emitted by journey.py at 975 by 674 and DPR 1.
"""
from pathlib import Path
import numpy as np
import json,sys
from PIL import Image
d=Path(sys.argv[1])
fit=json.loads(Path(__file__).with_name('fit.json').read_bytes())
report={}
for num in ('5961','5962'):
 photo,terrain=[np.asarray(Image.open(d/(prefix+num+'.png')).convert('L')).astype(int) for prefix in ('scan','ground')]
 assert photo.shape==(674,975)
 # Isolate the contained photo using the columns affected by the opacity toggle.
 change=np.abs(photo-terrain)>2
 cx,=np.where(change.sum(axis=0)>100)
 y0=np.where(change.sum(axis=1)>100)[0][0]
 span=len(cx)
 assert span==564 and cx[-1]-cx[0]==563
 delta=[]
 for col,observed,est in fit[num]['test']:
  x=int(cx[0]+(col+.5)*span/3900)
  y=int(y0+(observed+.5)*span/3900)
  # Both scans and the unblended render have dark sky and bright terrain.
  def edge(image):
   values=np.median(image[y-12:y+13,x-1:x+2],axis=1)
   assert values[0]<110 and (values>110).sum()>=3,(num,x,y,values.tolist())
   return int(np.argmax(values>110))+y-12
  delta.append(edge(terrain)-edge(photo))
 report[num]=dict(photo_width_px=span,held_out_columns=len(delta),RMS_px=float(np.sqrt(np.mean(np.square(delta)))),max_abs_px=max(map(abs,delta)),signed_errors_px=delta)
 assert report[num]['RMS_px']<3
print(json.dumps(report,indent=2))
