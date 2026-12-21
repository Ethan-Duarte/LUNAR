"""Download a complete PDS LOLA cylindrical elevation grid. Standard library only."""
from __future__ import annotations

import argparse
from dataclasses import dataclass
from datetime import datetime, timezone
import hashlib
import http.client
import json
import os
from pathlib import Path
import shutil
import sys
import time
import urllib.request

BASE = ('https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/'
        'lrolol_1xxx/data/lola_gdr/cylindrical/img/')
SIZES = {4: 1, 16: 1, 64: 1, 128: 1, 256: 2, 512: 4, 1024: 12}
MIB = 1024**2
CATALOG = Path(__file__).with_name("pds_lola.json")


@dataclass(frozen=True)
class Tile:
    name: str
    ppd: int
    south: int
    north: int
    west: int
    east: int
    pin: dict

    @property
    def size(self):
        return 2 * (self.north - self.south) * (self.east - self.west) * self.ppd**2


def tiles(ppd, catalog):
    """Partition 0..360 E by +90..-90 latitude, including both polar rows."""
    n = SIZES[ppd]
    dy, dx = 180 // n, 360 // n
    for north in range(90, -90, -dy):
        south = north - dy
        hemi = 'N' if north > 0 else 'S'
        for west in range(0, 360, dx):
            east = west + dx
            name = f'LDEM_{ppd}'
            if n > 1:
                name += f'_{abs(south):02}{hemi}_{abs(north):02}{hemi}_{west:03}_{east:03}'
            yield Tile(name, ppd, south, north, west, east, catalog['products'][name])


def parse_label(data, tile):
    """Validate only the pinned PDS3 LDEM layouts. Not a general PDS reader."""
    fields = {}
    for line in data.decode('ascii').splitlines():
        key, eq, value = line.partition('=')
        if eq:
            fields[key.strip()] = value.split('<')[0].strip().strip('"')
    strings = {
        'PDS_VERSION_ID': 'PDS3', 'DATA_SET_ID': 'LRO-L-LOLA-4-GDR-V1.0',
        'PRODUCT_ID': tile.name, 'TARGET_NAME': 'MOON', 'INSTRUMENT_ID': 'LOLA',
        'FILE_NAME': tile.name + '.IMG', '^IMAGE': tile.name + '.IMG',
        'SAMPLE_TYPE': 'LSB_INTEGER', 'UNIT': 'METER', 'RECORD_TYPE': 'FIXED_LENGTH',
        'MAP_PROJECTION_TYPE': 'SIMPLE CYLINDRICAL', 'POSITIVE_LONGITUDE_DIRECTION': 'EAST',
        'COORDINATE_SYSTEM_NAME': 'MEAN EARTH/POLAR AXIS OF DE421',
    }
    rows = (tile.north - tile.south) * tile.ppd
    cols = (tile.east - tile.west) * tile.ppd
    numbers = {
        'FILE_RECORDS': rows, 'RECORD_BYTES': 2 * cols, 'LINES': rows, 'LINE_SAMPLES': cols,
        'SAMPLE_BITS': 16, 'SCALING_FACTOR': .5, 'OFFSET': 1737400, 'MAP_RESOLUTION': tile.ppd,
        'MINIMUM_LATITUDE': tile.south, 'MAXIMUM_LATITUDE': tile.north,
        'WESTERNMOST_LONGITUDE': tile.west, 'EASTERNMOST_LONGITUDE': tile.east,
    }
    for key, expected in {**strings, **numbers}.items():
        actual = fields.get(key)
        if actual is None or (float(actual) if key in numbers else actual) != expected:
            raise ValueError(f'{tile.name} label field {key}: expected {expected}, got {actual}')
    return {'version': fields['PRODUCT_VERSION_ID'], 'created': fields['PRODUCT_CREATION_TIME'],
            'rows': rows, 'columns': cols, 'south': tile.south, 'north': tile.north,
            'west': tile.west, 'east': tile.east}


def get(url, start, stop, total):
    """One bounded HTTPS response. Reject ignored ranges, transformed data or truncation."""
    length = stop - start
    headers = {'User-Agent': 'LUNAR-Science/1', 'Accept-Encoding': 'identity'}
    if total is not None:
        headers['Range'] = f'bytes={start}-{stop-1}'
        url += f'?lunar_bytes={start}-{stop-1}'
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=90) as r:
                if not r.url.startswith(BASE) or r.headers.get('Content-Encoding', 'identity') != 'identity':
                    raise ValueError('Unexpected redirect or encoding')
                if total is None:
                    if r.status != 200:
                        raise OSError('Incomplete label response')
                elif r.status != 206 or r.headers.get('Content-Range') != f'bytes {start}-{stop-1}/{total}':
                    raise OSError(f'Expected exact HTTP 206 for {headers["Range"]}, got {r.status}')
                data = r.read(length + 1)
                if len(data) != length:
                    raise OSError(f'Received {len(data)} bytes, expected {length}')
                return data
        except (OSError, http.client.HTTPException) as exc:
            if attempt == 3:
                raise
            print(f'Retrying {url} after {exc}', file=sys.stderr)
            time.sleep(2**attempt)


def atomic(path, data):
    tmp = path.with_name(path.name + '.writing')
    with tmp.open('wb') as f:
        f.write(data)
        f.flush()
        os.fsync(f.fileno())
    tmp.replace(path)


def write_json(path, data):
    atomic(path, (json.dumps(data, indent=2) + '\n').encode('utf8'))


def md5():
    # PDS archive integrity identifier. Also compute SHA-256 for local receipts.
    return hashlib.md5(usedforsecurity=False)


def stream_hash(path, length):
    a, b = md5(), hashlib.sha256()
    if length:
        with path.open('rb') as f:
            while length:
                buf = f.read(min(length, 2 * MIB))
                if not buf:
                    raise ValueError(f'Truncated file: {path}')
                length -= len(buf)
                a.update(buf)
                b.update(buf)
    return a, b


def reject(path):
    raise ValueError(f'Cache integrity failure for {path}. Move the affected file and its '
                     'associated .part and .resume.json files aside before retrying.')


def label(folder, tile, download):
    path = folder / (tile.name + '.LBL')
    fresh = not path.exists()
    length = tile.pin['label_bytes']
    if fresh and not download:
        return None
    if not fresh and path.stat().st_size != length:
        reject(path)
    data = get(BASE + path.name.lower(), 0, length, None) if fresh else path.read_bytes()
    dig = md5()
    dig.update(data)
    if dig.hexdigest() != tile.pin['label_md5']:
        reject(path)
    details = parse_label(data, tile)
    if fresh:
        atomic(path, data)
    return {**details, 'label_sha256': hashlib.sha256(data).hexdigest()}


def inspect(folder, tile):
    """Return verified bytes and running hashes. Do not modify even interrupted downloads."""
    path = folder / (tile.name + '.IMG')
    partial, state = path.with_suffix('.IMG.part'), path.with_suffix('.IMG.resume.json')
    if path.exists():
        if path.stat().st_size != tile.size:
            reject(path)
        a, b = stream_hash(path, tile.size)
        if a.hexdigest() != tile.pin['image_md5']:
            reject(path)
        return tile.size, a, b
    if not state.exists():
        if partial.exists():
            reject(partial)
        return 0, md5(), hashlib.sha256()
    info = json.loads(state.read_text(encoding='utf8'))
    done = info.get('length')
    if (type(done) is not int or not 0 <= done <= tile.size
            or info.get('expected_md5') != tile.pin['image_md5']
            or (done and not partial.is_file())):
        reject(state)
    a, b = stream_hash(partial, done)
    if b.hexdigest() != info.get('sha256') or (done == tile.size and a.hexdigest() != tile.pin['image_md5']):
        reject(partial)
    return done, a, b


def transfer(folder, tile, progress, chunk):
    path = folder / (tile.name + '.IMG')
    partial, state = path.with_suffix('.IMG.part'), path.with_suffix('.IMG.resume.json')
    done, a, b = progress
    if path.exists():
        return b.hexdigest()

    def checkpoint():
        write_json(state, {'expected_md5': tile.pin['image_md5'], 'length': done,
                           'sha256': b.hexdigest()})

    checkpoint()
    with partial.open('r+b' if partial.exists() else 'xb') as out:
        out.truncate(done)  # Only remove uncommitted bytes beyond the verified prefix.
        out.seek(done)
        while done < tile.size:
            stop = min(tile.size, done + chunk)
            data = get(BASE + path.name.lower(), done, stop, tile.size)
            out.write(data)
            out.flush()
            os.fsync(out.fileno())
            a.update(data)
            b.update(data)
            if done // (64*MIB) != stop // (64*MIB) or stop == tile.size:
                print(f'  {path.name} {stop / tile.size:.1%}', flush=True)
            done = stop
            checkpoint()
    if a.hexdigest() != tile.pin['image_md5']:
        reject(partial)
    # Check the persisted bytes as well as the HTTPS response stream.
    disk_md5, disk_sha = stream_hash(partial, tile.size)
    if disk_md5.digest() != a.digest() or disk_sha.digest() != b.digest():
        reject(partial)
    partial.replace(path)
    state.unlink(missing_ok=True)
    return b.hexdigest()


def run(args):
    catalog = json.loads(CATALOG.read_text(encoding='utf8'))
    selected = list(tiles(args.ppd, catalog))
    folder = args.out.expanduser().resolve() / f'{args.ppd}ppd'
    receipt = folder / 'receipt.json'
    print(f'{args.ppd} pixels/degree | {len(selected)} global grid file(s) | '
          f'{sum(t.size for t in selected):,} image bytes\n{folder}', flush=True)
    warning = None
    if args.ppd == 1024:
        warning = 'Preliminary 2011-2012 interpolated grids. Inspect before science use.'
    if args.ppd in (4, 128, 512):
        warning = ('PDS bytes 56-4095 of every selected image were zero in our '
                   'probes and differed from MIT. Inspect before use or choose 64/256.')
    if warning:
        print('CAUTION:', warning)
    progress, need = {}, 0
    for tile in selected:
        if label(folder, tile, False) is None:
            need += tile.pin['label_bytes']
        progress[tile.name] = inspect(folder, tile)
        need += tile.size - progress[tile.name][0]
        if args.verify_only and not (folder / (tile.name + '.IMG')).is_file():
            raise ValueError(f'Missing completed image: {tile.name}')
    if need and args.verify_only:
        raise ValueError('Missing labels or images. Run without --verify-only to resume.')
    ancestor = folder
    while not ancestor.exists():
        if ancestor.parent == ancestor:
            raise ValueError(f'Cannot locate drive for {folder}')
        ancestor = ancestor.parent
    if not ancestor.is_dir():
        raise ValueError(f'Expected a directory: {ancestor}')
    free = shutil.disk_usage(ancestor).free
    print(f'New bytes required: {need:,}. Free: {free:,}.')
    if not args.verify_only and need + 64*MIB > free:
        raise ValueError('Insufficient space including 64 MiB reserve. Choose another --out.')
    if args.dry_run:
        print('Dry run complete. No downloads or file changes.')
        return
    if not args.verify_only:
        folder.mkdir(parents=True, exist_ok=True)
    rows = []
    for i, tile in enumerate(selected, 1):
        print(f'[{i}/{len(selected)}] {tile.name}', flush=True)
        meta = label(folder, tile, not args.verify_only)
        sha = (progress[tile.name][2].hexdigest() if args.verify_only
               else transfer(folder, tile, progress[tile.name], args.chunk_mib * MIB))
        url = BASE + tile.name.lower()
        rows.append(dict(id=tile.name, image_url=url+'.img', label_url=url+'.lbl',
                         **meta, **tile.pin, image_bytes=tile.size, image_sha256=sha))
    result = {'ppd': args.ppd, 'archive_checksums': catalog['archive_checksums'],
              'horizontal_frame': 'Mean Earth/Polar Axis of DE421', 'warning': warning,
              'height_m': '0.5 * little-endian int16 relative to 1737400 m',
              'products': rows}
    if args.verify_only:
        saved = json.loads(receipt.read_text(encoding='utf8'))
        saved.pop('verified_utc', None)
        if saved != result:
            raise ValueError('Receipt differs from checked files. Re-run without --verify-only.')
    else:
        write_json(receipt, dict(verified_utc=datetime.now(timezone.utc).isoformat(), **result))
    print(f'Complete. PDS MD5 and label checks passed. Receipt: {receipt}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--ppd', required=True, type=int, choices=sorted(SIZES))
    parser.add_argument('--out', type=Path, default=Path('data/lola'), help='Parent folder for raw data')
    parser.add_argument('--chunk-mib', type=int, choices=(1, 2, 4, 8, 16), default=8)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--dry-run', action='store_true', help='Offline cache and free-space check')
    mode.add_argument('--verify-only', action='store_true', help='Offline verification against archive pins and receipt')
    try:
        run(parser.parse_args())
    except KeyboardInterrupt:
        print('Interrupted. Repeat the same command to resume.', file=sys.stderr)
        return 130
    except (OSError, ValueError, KeyError, TypeError, http.client.HTTPException) as exc:
        print(f'LOLA download stopped: {exc}', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
