# Whole-Moon LOLA download

**Choose 256 pixels per degree** for a global elevation archive at roughly 118 m grid spacing on the equator. It covers all longitudes and latitudes in four files. Budget 9 GB of free disk space. For a lighter global dataset, choose 64 pixels per degree, about 531 MB. Both are independent choices and neither requires the other.

These are the Lunar Orbiter Laser Altimeter (LOLA) gridded elevation products. Downloading them keeps the original data on your machine. It does **not** replace the portable viewer’s globe, install a new terrain layer, recalculate a horizon or confer scientific validation.

## Windows PowerShell

Extract the complete kit and open PowerShell in the folder containing `terrain`. Use Python 3.12 or replace `py -3.12` with `py -3.11`. If using a virtual environment, `python` also works. The downloader uses the standard library only. Keep `fetch_lola.py` and `pds_lola.json` together.

An optional 33 MB test checks network access and the whole verification process. Skip it if you are ready for the larger grid.

```powershell
py -3.12 .\terrain\fetch_lola.py --ppd 16 --out .\data\lola
py -3.12 .\terrain\fetch_lola.py --ppd 16 --out .\data\lola --verify-only
```

For the recommended global data, run the following from the same folder. To choose a different drive, change `$dest` to a writable folder before running the commands. No administrator permissions or accounts are required.

```powershell
$dest = ".\data\lola"
$ppd = 256
py -3.12 .\terrain\fetch_lola.py --ppd $ppd --out $dest --dry-run
if ($LASTEXITCODE -ne 0) { throw "Check the drive and cached files above." }

py -3.12 .\terrain\fetch_lola.py --ppd $ppd --out $dest
if ($LASTEXITCODE -ne 0) { throw "Download incomplete. Preserve the output folder." }

py -3.12 .\terrain\fetch_lola.py --ppd $ppd --out $dest --verify-only
if ($LASTEXITCODE -ne 0) { throw "Archive verification failed." }
Get-Content -Raw (Join-Path $dest "${ppd}ppd\receipt.json")
```

Expect four `.IMG` elevation arrays, four matching `.LBL` descriptions and a `receipt.json` in `data\lola\256ppd`. Both the download and offline verification must finish with **Complete. PDS MD5 and label checks passed**. The receipt lists source URLs, bounds, versions, byte counts and digests. A future ingest tool can use that receipt. Share the receipt for review if needed and keep the binary data local.

* **Resume.** Use one process per destination. Interrupt with Ctrl+C. Repeat the same download command with the same output path. Confirmed progress is retained in `.IMG.part` and `.IMG.resume.json`. A restarted transfer rehashes that prefix and discards only uncommitted trailing bytes. Each complete image is read back before renaming. The assigned archive hashes are checked even for existing files.
* **Slow or unreliable network.** Progress prints every 64 MiB and at the end of each image. A network request retries up to three times. Add `--chunk-mib 1` for shorter requests, including on resume. The server must return the exact requested partial content over HTTPS. Proxies that ignore byte-range requests cannot be used safely. The script never disables certificate verification.
* **Corruption or changed archive.** A mismatch stops the download. Keep the original file for diagnosis. If an individual cached file is bad, move it and any associated partial file and resume record aside together, then repeat. If a clean copy repeatedly fails, check the source release before changing any expected digest. An interrupted final receipt can be recreated by running the download command, which rechecks files first.
* **Storage.** The dry run checks existing files and disk space offline, including a 64 MiB reserve. It creates no directories. For larger grids use a local drive with room for the whole selected dataset. Do not place the data in a Git checkout or a cloud-synced folder unless intended.

## Choices and caveats

The nominal east–west interval shrinks toward either pole. The table gives approximate equatorial spacing, not spatial accuracy, laser footprint size or guaranteed hazard resolution. Byte totals exclude labels, receipt and filesystem overhead.

| Pixels per degree | Equator | Images | Image bytes | Product and caution |
|---:|---:|---:|---:|---|
| 4 | 7.58 km | 1 | 2,073,600 | 2017 v3.0, archive discrepancy |
| 16 | 1.90 km | 1 | 33,177,600 | 2019 v3.1, fast trial |
| 64 | 474 m | 1 | 530,841,600 | 2019 v3.1, lighter global option |
| 128 | 237 m | 1 | 2,123,366,400 | 2017 v3.0, archive discrepancy |
| 256 | 118 m | 4 | 8,493,465,600 | 2019 v4.0, recommended |
| 512 | 59 m | 16 | 33,973,862,400 | 2017 v3.0, archive discrepancy |
| 1024 | 30 m | 144 | 135,895,449,600 | Preliminary 2011–12 products, interpolated, archival use |

**Observed discrepancy.** We compared the first 8,192 bytes of every 4–512 ppd image at the PDS Geosciences Node and the LOLA team’s MIT node. For 4, 128 and all sixteen 512 ppd files, PDS had zeros at offsets 56 through 4095 inclusive where the copies disagreed. The sampled bytes before and after that interval agreed. For the 4 ppd case we compared both complete files and found all differences confined to this interval. The PDS file still passes its published checksum. The cause has not been established. Preserve the original bytes and flag these locations for independent verification. Zero is also a valid elevation. Do not treat all zero elevations as missing or splice the two archives.

The 16, 64 and all four 256 ppd first windows agreed. That check does not prove full-copy equality. The two nodes also have different 256 ppd label versions. This tool consistently downloads from PDS Geosciences. The 1024 grid uses earlier data and interpolation. Its finer spacing is not a reason to substitute it for the newer 256 product.

### How to interpret the bytes

For these pinned products the paired PDS3 labels specify a north-first simple cylindrical grid, 0–360° east-positive longitude, Mean Earth/Polar Axis of DE421, signed little-endian 16-bit samples. Height above the 1,737,400 m reference sphere is `0.5 × DN` metres. Add the reference radius only when calculating radius. For zero-based row and column, use `latitude = north − (row + 0.5)/ppd` and `longitude = west + (column + 0.5)/ppd`. Retain this convention through longitude wrap. Native cells, seam checks and reference-frame checks are prerequisites to any viewer integration.

Complete grid extent does not mean direct hits in every cell. The newer product labels describe interpolation over sparse tracks and possible artifacts at 45° band boundaries. Laser count maps are separate products. SLDEM2015 combines LOLA and SELENE terrain camera information over roughly ±60° latitude. It cannot by itself complete a polar dataset. The adjusted 20 m south polar products are also separate. Keep the existing local terrain layers for near-field work until comparison tests justify a change.

## Evidence and primary references

Checked 16 December 2026. The supplied `pds_lola.json` contains the PDS-published MD5 values for 168 images and their detached labels plus checked label lengths. MD5 is used for correspondence with the archive. SHA-256 values in the resulting receipt are locally calculated. The script checks label dimensions, instrument, sample format, reference sphere, projection, bounds and longitude convention. It never substitutes another archive on failure.

* NASA PDS Geosciences Node, [LRO LOLA archive](https://pds-geosciences.wustl.edu/missions/lro/lola.htm), release 68, 15 December 2026. Identifies the NASA GSFC producing team and the archive and data node relationship. The release date is distinct from the dates of the gridded products above.
* David E. Smith and LRO LOLA Team, NASA Goddard Space Flight Center, [Gridded Data Records, cylindrical IMG products](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/cylindrical/img/), 2011–19. For examples see [64 ppd label](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/cylindrical/img/ldem_64.lbl), [256 ppd label](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/cylindrical/img/ldem_256_00n_90n_000_180.lbl) and [1024 ppd label](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/cylindrical/img/ldem_1024_00n_15n_000_030.lbl). All 168 detached labels downloaded, MD5-checked and parsed.
* PDS Geosciences Node, [LOLA release checksum file, 15 December 2026](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx_261215.md5), [checksum conventions](https://pds-geosciences.wustl.edu/dataserv/checksums.html). The complete 48,013,826-byte checksum file was downloaded for this release. Its SHA-256 is in the supplied catalogue. If the dated link rotates, check the [volume directory](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/).
* LOLA Science Team, [MIT LOLA Data Node](https://imbrium.mit.edu/DATA/LOLA_GDR/CYLINDRICAL/IMG/), rolling archive, sampled 16 December 2026 as a cross-check only. See `evidence.json` for both hosts’ window hashes, range responses, label counts and complete test receipts.
* M. K. Barker et al., [High-resolution lunar topography, SLDEM2015](https://pgda.gsfc.nasa.gov/products/54), [Icarus 273, 2016](https://doi.org/10.1016/j.icarus.2015.07.039). Product documentation checked to distinguish its sensors and geographic extent. No SLDEM files are requested here.

The command-line tests ran on Linux with CPython 3.12. The complete 4 and 16 ppd products passed live download and offline revalidation. Altering the SHA-256 field in each receipt caused offline verification to fail as expected. An 8 MiB request at offset 32 MiB in the 256 ppd tile spanning 90°S–0° and 180–360°E also passed the HTTP range and length checks. Larger grids were checked through labels and bounded HTTP ranges, with two representative probes for 1024 ppd. The initial tests do not establish full large-file transfer behavior, native Windows behavior or scientific suitability. Re-run the offline transport, geometry, cache, disk and interruption tests from the kit root with `python -m unittest discover -s terrain -p test_fetch_lola.py`.
