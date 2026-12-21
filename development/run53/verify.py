"""Check the saved screen-space evidence. Does not require the terrain service."""
from pathlib import Path
import json
from collections import Counter
out=Counter()
root=Path(__file__).resolve().parent
for file in ['navigation','polar','zoom','recovery']:
    d=json.loads((root/(file+'.json')).read_bytes())
    assert not d['errors']
    if 'events' in d:
        rows=[(e['name'],e['coverage']) for e in d['events']]
    else:
        assert 'integrity check failed' in d['reason']
        rows=[(k,d[k]) for k in ('cache','resize')]
    for name,c in rows:
        assert len(c['bins'])==25
        q=sum((Counter(b) for b in c['bins']),Counter())
        assert sum(q.values())==c['width']*c['height']
        assert q['missing']==0
        assert (q['level']>0) != (q['finer']>0)
        assert (c['survey']>=0)==(q['finer']>0)
        assert c['ppd'] in (16,32,64,128,256)
        out['views']+=1
        out['terrain']+=q['level']+q['finer']
        out['sky']+=q['sky']
        out['missing']+=q['missing']
        print(name,c['width'],c['height'],c['ppd'] if c['survey']<0 else 'chart',q['level']+q['finer'])
assert out['views']==13 and out['terrain']==7212595
print(dict(out))
