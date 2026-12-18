"""Rebuild and verify the educational catalogue without consulting prior app data."""
import argparse
import csv
import datetime as dt
import hashlib
import html
import json
import re
from collections import Counter
from pathlib import Path

from editorial import FEATURES, GUIDE, OPERATORS

HERE = Path(__file__).resolve().parent
PUBLIC = HERE.parents[2] / 'frontend' / 'public'
FACTS = HERE / 'locations.json'
OUTPUT = PUBLIC / 'data' / 'missions.json'
FEATURE_URL = 'https://planetarynames.wr.usgs.gov/Feature/'
SOURCES = {}
with (HERE / 'sources.tsv').open(encoding='utf-8') as stream:
    for record in csv.DictReader(stream, delimiter='\t'):
        key = record['key']
        if key in SOURCES or not record['url'].startswith('https://'):
            raise ValueError(f'Invalid reference {key}')
        SOURCES[key] = record


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def rows(path):
    """Read simple NASA and Gazetteer HTML tables. Never execute site content."""
    source = path.read_text(encoding='utf-8')
    geometry = None
    if path.name != 'table.html':
        selected = set(re.findall(r'<option label="LOLA 2011" value="(\d+)"\s+selected', source))
        if len(selected) != 1 or 'Planetographic, +East, -180 - 180' not in source:
            raise ValueError(f'Review the coordinate convention in {path}')
        geometry = 'geometry geom-' + selected.pop() + ' cs-2'
    for attrs, row in re.findall(r'<tr\b([^>]*)>(.*?)</tr>', source, re.I | re.S):
        cells = re.findall(r'<t[hd]\b[^>]*>(.*?)</t[hd]>', row, re.I | re.S)
        if geometry and cells and cells[0] in ('Center Latitude', 'Center Longitude') and geometry not in attrs:
            continue
        if cells:
            yield [' '.join(html.unescape(re.sub('<[^>]+>', ' ', item)).split()) for item in cells]


def signed(text):
    number, axis = text.split()
    if axis not in ('N', 'E', 'S', 'W'):
        raise ValueError(text)
    return float(number) * (-1 if axis in ('S', 'W') else 1)


def extract(raw):
    """Use only exact object selectors. Validate NASA's two coordinate columns."""
    table = raw / 'table.html'
    hashes = {'table.html': digest(table)}
    required = {e.selector for e in GUIDE} - FEATURES.keys()
    selected = {}
    months = 'January February March April May June July August September October November December'.split()
    for row in rows(table):
        if row[0] not in required:
            continue
        name, category, utc, hemispheres, east_360, note = row[:6]
        lat, lon = map(signed, hemispheres.split(','))
        n, e = map(float, east_360.split(','))
        if name in selected or n != lat or abs((lon - e + 180) % 360 - 180) > 1e-8:
            raise ValueError(f'Duplicate or ambiguous NASA record {name}')
        day, month, year = utc.split()
        date = dt.date(int(year), months.index(month) + 1, int(day))
        selected[name] = dict(event=category, date_utc=date.isoformat(), lat=lat, lon=lon, note=note)
    if selected.keys() != required:
        raise ValueError(f'Missing NASA records {required - selected.keys()}')
    for selector, expected_name in FEATURES.items():
        path = raw / f'{selector}.html'
        hashes[path.name] = digest(path)
        # rows() selects the LOLA 2011 center, independent of historical geometry ordering.
        fields = {}
        for row in rows(path):
            if len(row) == 2:
                fields.setdefault(*row)
        if (fields['Target'], fields['Feature ID'], fields['Feature Name']) != ('Moon', selector, expected_name):
            raise ValueError(f'Unexpected USGS feature {selector}')
        selected[selector] = dict(feature=expected_name, lat=float(fields['Center Latitude'].split()[0]),
                                  lon=float(fields['Center Longitude'].split()[0]))
    return {'raw_sha256': hashes, 'positions': selected}


def explain(entry, point):
    if 'feature' in point:
        return f"Map pin at the center of {point['feature']}. The exact landing point is unspecified."
    if point['event'] == 'Rover':
        return 'Rover endpoint. The listed date marks arrival of the lander.'
    if entry.key == 'luna-9':
        return 'Nominal pin only. NASA flags a likely offset of at least 10 km in an unknown direction.'
    if entry.key == 'luna-13':
        return 'Approximate landing location based on historical reports.'
    if entry.key == 'lcross-centaur':
        return 'Intentional impact of the upper stage. The observing spacecraft struck separately.'
    if point['event'] == 'Impact':
        return 'Probable impact site from orbital imagery.'
    if point['event'] == 'Crewed Landing':
        return 'Lunar module descent stage.'
    return 'Lander location from orbital imagery.'


def catalog(positions):
    result = []
    for entry in GUIDE:
        point = positions[entry.selector]
        agency, country = OPERATORS[entry.operator]
        if entry.selector in FEATURES:
            url = FEATURE_URL + entry.selector
            status = 'retired' if entry.key == 'apex-cp-12' else 'planned'
            if point['feature'] != FEATURES[entry.selector]:
                raise ValueError(f'Review feature {entry.selector}')
        else:
            url = SOURCES['nasa']['url']
            status = {'Impact': 'crashed', 'Rover': 'landed', 'Lander': 'landed',
                      'Soft Landing': 'landed', 'Crewed Landing': 'landed'}[point['event']]
            dt.date.fromisoformat(point['date_utc'])
        result.append(dict(id=entry.key, name=entry.name, agency=agency, country=country,
                           date_utc=point.get('date_utc', ''), lat=point['lat'], lon=point['lon'],
                           status=status, kind='crewed' if point.get('event') == 'Crewed Landing' else 'robotic',
                           summary=entry.summary, question=entry.question, location_note=explain(entry, point),
                           source_url=url, story_url=SOURCES[entry.citation]['url']))
    return result


def verify(entries, raw=None):
    patches = json.loads((PUBLIC / 'data' / 'patches' / 'patches.json').read_text(encoding='utf-8'))
    keys = {item['id'] for item in entries}
    if len(entries) != len(keys) or keys != {k for p in patches['patches'] for k in p['sites']}:
        raise ValueError('Mission keys and terrain associations differ')
    if Counter(item['status'] for item in entries) != {'landed': 30, 'crashed': 6, 'retired': 1, 'planned': 4}:
        raise ValueError('Review changes to mission classifications')
    for field in ('question', 'summary'):
        if len(set(item[field] for item in entries if item[field])) != len(keys):
            raise ValueError(f'Check {field} coverage')
    for item in entries:
        if not (-90 <= item['lat'] <= 90 and -180 <= item['lon'] <= 180):
            raise ValueError(item['id'])
    history = PUBLIC / 'lunar' / 'history'
    credits = json.loads((history / 'credits.json').read_text(encoding='utf-8'))
    if {credit['file'] for credit in credits} != {path.name for path in history.glob('*.jpg')}:
        raise ValueError('Photo credits incomplete')
    for credit in credits:
        name = credit['file']
        if digest(history / name) != credit['sha256'] or (raw and digest(raw / name) != credit['sha256']):
            raise ValueError(f'Review image provenance for {name}')
    print(f'{len(keys)} mission keys, {len(patches["patches"])} terrain patches, {len(credits)} photo hashes verified')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--raw', type=Path, help='Directory of downloaded NASA and USGS originals')
    parser.add_argument('--write', action='store_true', help='Update generated files instead of checking them')
    args = parser.parse_args()
    facts = extract(args.raw) if args.raw else json.loads(FACTS.read_text(encoding='utf-8'))
    entries = catalog(facts['positions'])
    verify(entries, args.raw)
    for path, data in ((FACTS, facts), (OUTPUT, entries)):
        if args.write:
            path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
            print('Wrote', path.name)
        else:
            saved = json.loads(path.read_text(encoding='utf-8'))
            if path == FACTS and data['raw_sha256'] != saved['raw_sha256']:
                print('Source byte hashes changed. Review page updates before accepting new provenance.')
                data, saved = data['positions'], saved['positions']
            if saved != data:
                raise SystemExit(f'Check failed for {path.name}')
            print('Matched', path.name)


if __name__ == '__main__':
    main()
