# View full-Moon LOLA data locally

The browser can read the four LDEM_256 images already verified with the science kit. The local server computes only requested tiles, keeping the 8.49 GB of raw data outside the web directory. It binds to the loopback interface. No Git commit, Web service or second copy of the planet is needed.

On Windows, the shortest path is to open `START_GLOBAL_LOLA.bat` in the extracted portable package and pick your existing science kit folder. For a quick visual check select 10° latitude, 180° longitude. Press **Place an observer**, **Surface**, then **Find daylight**. The native interpolated elevation there is 3,926.875 m. At (0°, 0°) the existing Surveyor 6 chart takes visual precedence.

## Launch from source

Use 64-bit Python 3.10 or newer and NumPy. The example assumes PowerShell in the repository root and a built site at `frontend/dist`. If you have a prebuilt viewer elsewhere, change `$site` to its folder containing `index.html`. Select the built web files alone. Do not serve a private folder containing unrelated files.

```powershell
$data = Read-Host 'Science kit folder or folder containing the four IMG files'
$site = '.\frontend\dist'
$tool = '.\tools\lola_tiles\lola.py'
py -3.12 -c "import numpy; print(numpy.__version__)"
py -3.12 $tool serve --data $data --site $site --open
```

If the import fails, install NumPy into that interpreter with `py -3.12 -m pip install numpy` or use an existing environment with NumPy. Replace `py -3.12` consistently if using a different Python. The source build follows the project's frontend setup. An already built portable site works directly.

The server checks each expected image size, SHA-256, PDS MD5 and six reference elevations. It also checks any accompanying PDS labels and receipt. Wait for the address ending in `/?lola=1`. The port is chosen automatically unless you specify `--port`. Keep the terminal open and stop with Ctrl+C. Use a new browser tab after changing inputs or restarting. To inspect an already verified cache faster, add `--quick-check`. This explicitly skips rehashing the IMG files and requires the four pinned labels and the verified science receipt. A correct receipt alone cannot establish the integrity of the current file contents.

The server expects the original product names in [products.json](products.json), with uppercase stems and `.IMG` and `.LBL` extensions as written by the kit. It accepts a path to the kit, `data`, `lola` or `256ppd` folder. [Acquisition and recovery](../../development/run46/terrain/README.md) is only needed for missing or damaged products.

## Verify or prepare a portable subset

For a separate full check, including adjacent tiles and PDS corner samples, run the following from the same shell. The optional report path must be new.

```powershell
py -3.12 $tool check --data $data --report .\lola-check.json
```

To share a small local display region, generate a static folder alongside a **copy** of the built viewer's `index.html`. The example centres a box on the equator and crosses 0° east. It includes all four levels. Choose a fresh destination. Existing files are never overwritten.

```powershell
py -3.12 $tool export --data $data --out "$site\lola" --center 0 0 --radius 2
py -3.12 -m http.server 8787 --bind 127.0.0.1 --directory $site
```

The example creates 40 tile files, 5,325,120 raw bytes in total, plus the manifest. Open [the local viewer](http://127.0.0.1:8787/?lola=1). Copy the entire built folder with `lola` to transfer it. Serve it over local HTTP on the destination machine too. The tile reader uses `fetch` and WebCrypto. The local server mode with IMG files supplies the native skyline API. An export contains display elevations only.

- `--center` takes latitude then east longitude in degrees. `--radius` is the half-width of a latitude and longitude box, default 2°. It is not a kilometre radius. Longitude wraps and latitude clips at the poles. Leave room around your target for the projected surface. A needed tile outside the pack can prevent a complete level from being displayed.
- To export everything, replace `--center 0 0 --radius 2` with `--global`. This creates 86,085 tiles containing 11,460,323,880 raw bytes plus manifest and filesystem overhead. Reserve at least 13 GB of additional space. Full export is optional. On-demand serving uses a 96-tile cache and at most two simultaneous conversion jobs.
- If a receipt, image, control or hash fails, preserve the inputs and recheck the science kit. Avoid editing the pins to bypass the error.

## Data contract

[LRO LOLA product label](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/cylindrical/img/ldem_256_00n_90n_000_180.lbl) · [All product URLs and identities](products.json) · [Run 50 evidence](../../development/run50/terrain/README.md).

The pixel-centred grid uses Mean Earth/Polar Axis of DE421, positive east longitude and north-first rows. At level `p` pixels per degree, centre coordinates in sample indices are `i = (lonE mod 360) p − 0.5` and `j = (90 − lat) p − 0.5`. Wrap columns and clamp rows to the nearest polar row. A containing-cell spot check uses the cell under the coordinate. At cell boundaries the bilinear display uses neighbouring centres.

| Level | Tile columns × rows | Native samples per displayed cell |
| ---: | ---: | ---: |
| 32 | 45 × 23 | 8 × 8 |
| 64 | 90 × 45 | 4 × 4 |
| 128 | 180 × 90 | 2 × 2 |
| 256 | 360 × 180 | 1 × 1 |

- `/lola/manifest.json` records the schema, scale, registration, **reference** image hashes and verification mode. A static export adds a `tiles` dictionary keyed by `p/x/y` with SHA-256 per tile.
- `/lola/{p}/{x}/{y}.bin` is a 258 × 258 row-major signed little-endian int16 array of 133,128 bytes. The central 256 × 256 samples have a one-cell gutter on all sides. Only the first 128 interior rows of the last 32 ppd row are geographic samples. The rest repeat the final row.
- Multiply the signed value by 0.5 for metres above the 1,737,400 m reference sphere. Each lower level averages the native block directly in integer units and rounds to the nearest integer, ties to even. This is a visual filter with up to 0.25 m rounding relative to the unrounded mean. It gives no estimate of elevation uncertainty.
- `/lola/horizon.json?lat=0&lon=0&mast=2` accesses a separate calculation against the native grid. Supply latitude in [−90,90]°, east longitude in [−360,360]° and observer height in [0,1000] metres above the surface. The server handles one skyline at a time. Coarsened tiles, display blending and camera state do not enter this calculation. Existing polar and local products retain their independent roles.
- A global raster has interpolation and finite sampling limits. No display tile establishes a safe landing site or certifies a light, power or communications percentage.

## Offline tests

```powershell
py -3.12 -B -m unittest discover -s .\tools\lola_tiles -p test_tiles.py -v
```

These tests use synthetic patterns and small public data extracts. The separate check and [end-to-end test](../../development/run50/terrain/README.md) exercise your full images.


## Native skyline and example data

In Advanced → Observe, expand **Compare native global terrain**. The local server traces 720 bearings at 0.5° spacing, each at 2,202 ranges to 300 km using the Atlas sample grid and reference sphere. It queries the original half-metre encoded samples with bilinear interpolation. The final half-cell at each pole tapers to the mean of the closest ring, an explicit inference to avoid longitude dependence at the same point. The response counts affected samples. This convention is separate from edge padding of display tiles. Select **View highest clear Sun** to move the clock to the highest sampled solar altitude with more than 99.9% of the disc visible in the study. The terrain chain used by the base and main results is unchanged.

The file viewer and Pages include two complete examples at 10° N and 0° or 180° E with stored 2 m skylines, a total of 30 real tiles. To regenerate in a fresh folder run `python tools/lola_tiles/build_examples.py --data "$data" --out rebuilt-examples`. Compare that output to `frontend/public/data/ldem-examples`. HTTP mode with `?lola=1` always uses the requested local server. The Surveyor 6 area has an existing local chart at 0° N, 0° E. Use 15° N, 180° E to test streaming beyond both examples.
