"""Create a reversible delta from Run 51 to a self-hosted Run 52 viewer."""
import argparse
import json
from pathlib import Path
import sys
from zipfile import ZipFile, ZIP_DEFLATED

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from public_setup import viewer, content, sha

BAT = r"""@echo off
setlocal
pushd "%~dp0"
py -3.12 -V >nul 2>&1
if errorlevel 1 goto fallback
py -3.12 -B update.py %ARGS%
goto done
:fallback
python -B update.py %ARGS%
:done
set "code=%errorlevel%"
popd
pause
exit /b %code%
"""
OLD = 'LUNAR-Global-Run51/'
OUT = 'LUNAR-Camera-Update-Run52/'


def build(previous, destination):
    listing = dict(viewer())
    new = {k: sha(content(listing[k])) for k in sorted(listing)}
    raw = (json.dumps(new, indent=2)+'\n').encode()
    with ZipFile(previous) as src, ZipFile(destination, 'x', ZIP_DEFLATED, compresslevel=7) as z:
        original = src.read(OLD+'viewer-files.json')
        old = json.loads(original)
        z.writestr(OUT+'51/viewer-files.json', original)
        z.writestr(OUT+'52/viewer-files.json', raw)
        for k in sorted(old.keys() | new.keys()):
            if old.get(k) == new.get(k):
                continue
            if k != 'index.html' and not (k.startswith('assets/') and k.endswith('.js')):
                raise ValueError(f'Unexpected additional change in {k}')
            if k in old:
                data = src.read(OLD+'viewer/'+k)
                if sha(data) != old[k]:
                    raise ValueError('Damaged original '+k)
                z.writestr(OUT+'51/'+k, data)
            if k in new:
                z.writestr(OUT+'52/'+k, content(listing[k]))
        code = (HERE/'update.py').read_text(encoding='utf8')
        code = code.replace('__OLD_SHA__', sha(original)).replace('__NEW_SHA__', sha(raw))
        z.writestr(OUT+'update.py', code)
        for name, param in [('Update',''),('Restore','--restore')]:
            z.writestr(OUT+name+'.bat', BAT.replace('%ARGS%', param).replace('\n','\r\n'))
        z.write(HERE/'START HERE.txt', OUT+'START HERE.txt')
    with ZipFile(destination) as check:
        if check.testzip() is not None:
            raise ValueError("ZIP validation failed")
    print(destination, destination.stat().st_size, 'bytes')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('previous', type=Path)
    parser.add_argument('destination', type=Path)
    args = parser.parse_args()
    build(args.previous, args.destination)
