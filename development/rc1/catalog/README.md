# Reproducing the mission catalogue

The local guide contains 41 locations. The [source register](SOURCES.md) records who published each claim and what was checked. The public browser uses the generated `frontend/public/data/missions.json` and local photographs. No network fetch is necessary for this guide. Online links are optional.

## Scope and decisions

The generator reads original editorial notes and named source selectors in `editorial.py`, the bibliography in `sources.tsv` and factual positions in `locations.json`. It never uses a previous catalogue as an input to reconstruction. Existing site keys and order are retained so scene selection, terrain coverage and saved identifiers continue to work.

- 36 historical points come from [NASA NSSDCA](https://nssdc.gsfc.nasa.gov/planetary/lunar/lunar_artifact_impacts.html). Both coordinate columns agree after converting west longitudes to negative degrees and wrapping the 0–360° convention. NASA gives UTC dates in a DE421 mean Earth/polar axis coordinate context. No sub-pixel frame refinement was attempted.
- The historical set includes 28 landing points, two rover endpoints and six impact markers. Rover dates describe lander arrivals. The LCROSS Centaur was an intentional impact. Luna 9 is a nominal marker with a likely offset of at least 10 km according to NASA’s note f. Luna 13 is approximate. Apollo markers locate the descent stages.
- The five regional pins use IAU/USGS feature centers in signed east-positive coordinates. The extractor selects the LOLA 2011 center in the displayed planetographic convention and checks feature ID, name and body. These are broad educational proxies. They do not locate a specific pad or promise a landing. Four represent announced mission plans. The [ispace-U.S. statement](https://www.ispace-inc.com/2026/07/15/ispace-u-s-update-on-contract-with-draper/) moves the fifth, CP-12, to a former target. The guide omits tentative dates for all five.
- All 41 keys, positions, crewed flags and the 36 UTC event dates matched checkout `43c4805` in a separate comparison after generation. A check against the patch index found 42 terrain patch records covering this same set of keys, including shared or repeated associations. This checks assignment, not terrain quality.
- The photographic credits and captions are based on [NASA’s Apollo mission archive](https://www.nasa.gov/specials/apollo50th/missions.html). No new photographic products or mission-specific spacecraft models have been added. Hardware scenes remain educational illustrations.

## Offline check

From the repository root with Python 3.10 or newer, run

```sh
python3 -B development/rc1/catalog/build_catalog.py
```

This validates the generated missions against the stored inputs, key coverage, status counts, field exercises and three photo hashes. It does not refresh source sites. After editing original copy or citations, use `--write` to regenerate the catalogue and review the changes. Keep the register synchronized with any new claims.

## Source refresh

Download the six original HTML pages and three NASA photographs into a temporary directory. The following example uses a POSIX shell and curl from the repository root. No third-party Python packages are needed.

```sh
raw=$(mktemp -d)
curl -fsSL https://nssdc.gsfc.nasa.gov/planetary/lunar/lunar_artifact_impacts.html -o "$raw/table.html"
for id in 4987 4321 4159 5381 3982
do
    curl -fsSL "https://planetarynames.wr.usgs.gov/Feature/$id" -o "$raw/$id.html"
done
python3 - "$raw" <<'PY'
import json, pathlib, subprocess, sys
for credit in json.loads(pathlib.Path('frontend/public/lunar/history/credits.json').read_text()):
    subprocess.run(['curl', '-fsSL', credit['source'], '-o', str(pathlib.Path(sys.argv[1]) / credit['file'])], check=True)
PY
python3 -B development/rc1/catalog/build_catalog.py --raw "$raw"
```

If source bytes change but extracted facts are identical, the tool reports the byte changes separately. Inspect the source and footnotes before accepting any revision with `--raw "$raw" --write`. USGS pages contain several historical geometries, so review reordered rows or coordinate-system changes manually. The downloaded source HTML stays outside the release.

## Checks performed on 16 December 2026

Both the offline and downloaded-source checks passed. All three Apollo JPEG SHA-256 digests matched fresh downloads. The targeted frontend tests passed all 13 test cases across three files. The tests mount real catalogue entries in a simulated DOM, exercise their guides, check URLs and local photo paths, and cover panel and scene state. They do not certify historical navigation, actual hardware geometry or landing conditions.

From `frontend/` with dependencies installed

```sh
node_modules/.bin/vitest run src/lunar/catalog.ui.test.tsx src/lunar/historical.ui.test.tsx src/lunar/qol.ui.test.tsx --maxWorkers=1
node_modules/.bin/oxlint src/lunar/catalog.ui.test.tsx src/lunar/missionNotes.ts src/lunar/MissionEducation.tsx src/scene/Missions.tsx
```
