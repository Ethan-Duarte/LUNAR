# Run 50 · LOLA data provenance and registration

18 December 2026 • [User instructions](../../../tools/lola_tiles/README.md) • [Data identities](../../../tools/lola_tiles/products.json)

## Measured results

[Full-grid evidence](verified.json) comes from a new public PDS download checked against the four host SHA-256 values and four PDS MD5 values. Python 3.12.16, NumPy 2.3.5 and Node 24.24.0 ran these checks on Linux.

| Check | Result |
| --- | --- |
| Source identity | All four files matched, 8,493,465,600 image bytes |
| Native containing-cell controls | All six exact |
| Output cells derived from the independent PDS corner requests | All 1,360 exact over four levels |
| Adjacent tile gutters | 48 pairs identical on overlapping samples |
| Local HTTP reader | 25 coordinate inputs × 4 levels. Maximum absolute difference from the scalar reference was 4.55 × 10⁻¹³ m |
| Exported 12-tile region | 5 coordinate inputs × 4 levels. Maximum absolute difference was 1.14 × 10⁻¹³ m. A deliberately damaged tile was rejected |
| Command-line export with `--center 0 0 --radius 2` | The 40 tiles contained 5,325,120 raw bytes. Every written file matched both its expected length and its manifest SHA-256 |
| Centre of the displayed patch at 0° latitude, 0° E | −718.75 m in both delivery modes. Absolute difference 0 m |

Seven additional offline unit tests passed. These cover address bounds, pole padding, all export addresses, scalar comparisons against a signed synthetic pattern, rounding ties, corner controls, damaged inputs and loopback routes. A separate quick-check launch against a packaged viewer in a directory with spaces served its HTML, JavaScript catalogue, manifest, native tile and a real equatorial 2 m skyline request with HTTP 200. The response had 720 bearings and 2,202 range samples per bearing. That request checks integration. The skyline's physical accuracy is a separate question.

The grid was fully hashed. Only selected cells were independently sampled. No full 11.46 GB static tree was written and no Windows execution is claimed here.

## Scientific scope

This work checks archive identity, coordinates, units, reduction, delivery and interpolation. A correctly decoded raster can still miss a narrow ridge or produce a biased horizon. No illumination, Earth visibility or operational availability result follows from a successful tile test. The observer-centred visual patch preserves the finer regional charts, with a transition into the globe mesh at its rim. The independent native skyline query reads elevations directly from the original maps. It does not derive its horizon from that transition.

### Sources checked

1. **NASA PDS Geosciences Node, LRO Lunar Orbiter Laser Altimeter archive.** [Instrument and release catalogue](https://pds-geosciences.wustl.edu/missions/lro/lola.htm), rolling archive, consulted 18 December 2026. Dataset LRO-L-LOLA-4-GDR-V1.0. Catalogue and the [15 December 2026 inventory](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx_261215.md5) underpin the [Run 46 acquisition code](../../run46/terrain/fetch_lola.py) and [Run 49 receipt audit](../../run49/README.md). File-level identity uses the archive MD5 and the recorded SHA-256 of the user's earlier verified run. Raw files stay outside the repository.
2. **David E. Smith and LRO LOLA Team, NASA Goddard Space Flight Center.** LDEM_256 global lunar shape map, four cylindrical GDR products, V4.0, 3 June 2019. [0–180° E north](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/cylindrical/img/ldem_256_00n_90n_000_180.lbl) · [180–360° E north](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/cylindrical/img/ldem_256_00n_90n_180_360.lbl) · [0–180° E south](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/cylindrical/img/ldem_256_90s_00s_000_180.lbl) · [180–360° E south](https://pds-geosciences.wustl.edu/lro/lro-l-lola-3-rdr-v1/lrolol_1xxx/data/lola_gdr/cylindrical/img/ldem_256_90s_00s_180_360.lbl). The PDS labels specify the dimensions, projected axes, body-fixed Mean Earth/Polar Axis of DE421, positive east longitude, 0.5 m per signed little-endian count and a 1,737,400 m reference radius. Height above this sphere and elevation above an equipotential surface are distinct. Observations span July 2009 to November 2016. The labels warn of possible artifacts where 45° latitude bands meet and document interpolation for incomplete coverage. Nominal 118.45 m spacing at the equator does not specify feature resolution, absolute accuracy or a pointwise uncertainty bound.
3. **LUNAR, Run 49 and Run 50 checks.** [Six PDS bytestrings](../../run49/pds-spot.json) read independently at C1, C2, equator, longitude seam, north and far side. On 18 December 2026, [pds_corners.py](pds_corners.py) also fetched the first eight and last eight rows of each public image. All eight requests returned HTTP 206 with the requested byte range and complete length. The 5,898,240 bytes were checked for exact range lengths and digested. [corners.json](../../../tools/lola_tiles/corners.json) retains 16 small 8 × 8 blocks, byte offsets and the digest of each eight-row response. These controls reuse the same science product and test the implementation, not independent altimetry.

## What is compared

- Each quadrant is 23,040 rows × 46,080 samples × 2 bytes. Shape, orientation and units are fixed by the labels. The 256 ppd visual layer is byte-preserving at native centres. Display levels 128, 64 and 32 average 2, 4 and 8 native rows and columns respectively, rounding once to integer counts. They are project previews, distinct from separately distributed PDS rasters at those nominal resolutions.
- The six spot controls interrogate the **containing cell** at each coordinate. The display and native horizon instead use bilinear interpolation between **cell centres**. At the equator on the prime meridian, the two tests yield −712.5 m and −718.75 m respectively. This coordinate lies on the intersection of four cells. A test comparing those two sampling rules as if equivalent would produce a spurious 6.25 m discrepancy.
- The gutter test compares both duplicate boundary sample columns or rows for 12 neighbouring pairs per level. It does not require natural relief on either side of an edge to be flat. Independently obtained corner blocks check longitude wrap, the opposite meridian and the north/south ordering, including cases where a source boundary falls inside a display tile.
- [crosscheck.py](crosscheck.py) computes scalar reference values from original PDS byte offsets with Python's little-endian `struct` decoder, looping over native cells directly. [sample_view.mjs](sample_view.mjs) fetches the tiles through the frontend's own TypeScript reader and uses the production `tileCoord`, `tileMetres`, `displayGrid` and `heightAt` functions. The projected centre test uses a synthetic fallback globe outside the native area. It exercises the surface data path, not the WebGL renderer. Tolerances are 10⁻⁷ m for double-precision tile interpolation and 10⁻³ m for the projected float32 centre. These are software agreement thresholds.
- The static subset test generates a 0.6° half-width box across the equator and 0° seam, serves it over loopback, then flips one bit in a temporary tile and requires the TypeScript checksum guard to reject it. A full 86,085-file static export is unnecessary to operate the dynamic server. Its file count is tested by enumerating addresses.

## Reproduction

Use Python 3.10+ with NumPy, Node 24 and the frontend dependencies already installed. From the repository root in PowerShell use a new report path.

```powershell
$data = Read-Host 'Folder containing the verified science kit or IMG files'
py -3.12 -B -m unittest discover -s .\tools\lola_tiles -p test_tiles.py -v
py -3.12 -B .\development\run50\terrain\crosscheck.py --data $data --report .\terrain-replay.json
```

The end-to-end test verifies the entire grid and uses temporary local web servers. Expected HTTP errors in the unit tests exercise invalid requests. An optional online replay of just the PDS corner ranges follows.

```powershell
py -3.12 -B .\development\run50\terrain\pds_corners.py .\tools\lola_tiles\corners.json
```
