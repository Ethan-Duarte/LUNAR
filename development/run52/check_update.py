"""Exercise the extracted ZIP on a DISPOSABLE prepared copy of Run 51."""
from pathlib import Path
from hashlib import sha256
import json
from unittest.mock import patch
import sys
import importlib.util

root = Path(sys.argv[1]).resolve()
updater = Path(sys.argv[2]).resolve()/'update.py'
if sys.argv[3:] != ['--disposable']:
    sys.exit('Requires --disposable and an expendable test copy')
spec = importlib.util.spec_from_file_location("update", updater)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
site = root/'public-site'
terrain = site/'ldem256-v1'


def snapshot():
    return {p.relative_to(terrain): (p.stat().st_ino, p.stat().st_mtime_ns, p.stat().st_size)
            for p in terrain.rglob('*') if p.is_file()}


def verify(version):
    manifest = (root/'viewer-files.json').read_bytes()
    assert sha256(manifest).hexdigest() == module.MANIFESTS[version]
    hashes = json.loads(manifest)
    for base in (root/'viewer', site):
        files = {p.relative_to(base).as_posix() for p in base.rglob('*')
                 if p.is_file() and terrain not in p.parents}
        assert files == hashes.keys()
        for k, expected in hashes.items():
            assert sha256((base/k).read_bytes()).hexdigest() == expected


before = snapshot()
assert len(before) == 16849
verify('51')
assert module.upgrade(root) == 11
verify('52')
assert module.upgrade(site) == 0
assert module.upgrade(root, True) == 11
verify('51')
original = (site/'index.html').read_bytes()
module.install(site/'index.html', b'preserve custom content')
try:
    module.upgrade(root)
except ValueError as exc:
    assert 'Local changes' in str(exc)
    assert (site/'index.html').read_bytes() == b'preserve custom content'
    print('Refused edited viewer')
else:
    raise AssertionError('unexpected acceptance of edits')
finally:
    module.install(site/'index.html', original)
verify('51')
write = module.install


def fail_once_at_index(path, data):
    if path == site/'index.html':
        raise OSError('injected interruption')
    write(path, data)


with patch.object(module, 'install', fail_once_at_index):
    try:
        module.upgrade(root)
    except OSError as exc:
        assert 'injected' in str(exc)
    else:
        raise AssertionError('missed fault')
verify('51')
print('Verified recovery from write failure')
assert module.upgrade(site) == 11
verify('52')
assert snapshot() == before
print('Verified both viewer copies and unchanged metadata for all 16849 terrain files.')
