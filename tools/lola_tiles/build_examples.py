"""Build the two self-contained comparison points. Requires a verified complete grid."""
import argparse
import json
from pathlib import Path
from pyramid import Grid
from lola import export
from native_skyline import calculate

def build(grid,out):
    for name,lon in [('east',0),('far',-180)]:
        dest = out/name
        export(grid,dest,(10,lon),.55)
        (dest/'point.json').write_text(json.dumps(calculate(grid,10,lon,2),allow_nan=False)+'\n')

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--data',required=True)
    p.add_argument('--out',type=Path,required=True)
    args=p.parse_args()
    build(Grid.open(args.data),args.out)
