"""Create the host-side ZIP after the self-hosted production build."""
from pathlib import Path
import argparse
import json
import zipfile
from public_setup import ROOT, viewer, content, sha

PREFIX = 'LUNAR-Global-Run57/'


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('output', type=Path)
    out = p.parse_args().output
    if (ROOT/'viewer').exists():
        raise ValueError('Use the source checkout and a clean frontend/dist build')
    assets = dict(viewer())
    approved = ['tools/public_setup.py', 'tools/launch_global.py',
                'tools/lola_tiles/wac.py','tools/lola_tiles/wac_sources.json',
                'tools/lola_tiles/display_pack.py','tools/lola_tiles/display_pin.json',
                'tools/lola_tiles/pyramid.py','tools/lola_tiles/public_pack.py',
                'tools/lola_tiles/products.json','tools/lola_tiles/public_pin.json',
                'development/run46/terrain/fetch_lola.py','development/run46/terrain/pds_lola.json',
                'LICENSE','NOTICE','THIRD_PARTY_LICENSES.txt','PUBLIC_LOLA.md']
    with zipfile.ZipFile(out,'x',zipfile.ZIP_DEFLATED,compresslevel=3) as z:
        manifest = {}
        for k,v in sorted(assets.items()):
            data = content(v)
            z.writestr(PREFIX+'viewer/'+k,data)
            manifest[k]=sha(data)
        z.writestr(PREFIX+'viewer-files.json',json.dumps(manifest,indent=2)+'\n')
        for k in approved:
            z.write(ROOT/k,PREFIX+k)
        for name in ['Upgrade.bat','01-Prepare.bat','02-Preview.bat','03-Check-Live.bat','start.cmd','START HERE.txt']:
            s = (ROOT/'tools/public_kit'/name).read_text(encoding='utf8')
            z.writestr(PREFIX+name,s.replace('\n','\r\n').encode('utf8'))
    with zipfile.ZipFile(out) as z:
        bad=z.testzip()
        if bad:
            raise ValueError(f'ZIP validation failed at {bad}')
    print(out, out.stat().st_size, 'bytes',len(manifest),'website files before terrain')


if __name__=='__main__':
    main()
