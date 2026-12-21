# Global terrain delivery · Run 51

Use [the setup guide](../../PUBLIC_LOLA.md) to assemble or publish the site. All results below predate external publication. No account or production service was used.

## Delivery and calculation

The terrain is a versioned, read-only collection of static files. Surface, profile and design workers load regions as needed. The origin is fixed at build time by VITE_LUNAR_TERRAIN. The value self resolves beside the site entry point. An absolute HTTPS address supports a separate viewer. A blank value retains the original behavior. No raw ephemeris queries or facility designs are sent. Static requests do reveal which regions are loaded. Guest browsers must support HTTPS, Web Crypto, DecompressionStream and workers.

[The four pinned products](../../tools/lola_tiles/products.json) total 8,493,465,600 image bytes. Source verification includes the PDS MD5s, local SHA-256s and six containing-cell controls. [Build record](pack.json) uses the older local source manifest for input provenance. Its levels and 256-cell tile size describe that input interface. On the public wire only the native global 256 pixels/degree grid is represented.

- [public_pack.py](../../tools/lola_tiles/public_pack.py) makes 90×180 regions of two degrees each. Each file has a 512² core plus one cell on every edge. Longitude wraps at zero. The polar gutter repeats the end row. Signed little-endian half-metre readings above a 1,737,400 m sphere are differenced modulo 65536 independently per row, zigzag encoded, split into two byte planes and zlib compressed. Every exported region goes through an exact integer round trip. Sixteen-bit source quantization is retained.
- The 648 smaller files enclose the height range of each 16×16 block, including a one-pixel interpolation margin. Each covers 10°×10° and contains two 160×160 signed little-endian arrays, minima then maxima. The index contains two float64 little-endian pole means in native counts, then SHA-256 digests of uncompressed wire bytes in row-major order, native regions first. Browser and packer pin the [same index](../../tools/lola_tiles/public_pin.json). After all regions, bounds and index, 16,849 files totalled 2,785,584,032 bytes.
- [trace.ts](../../frontend/src/world/trace.ts) follows the established spherical radial samples. Elevation atan2(r cos δ − eye, r sin δ) increases with positive terrain radius r for 0 < δ < π. Bilinear interpolation is bounded by its four corners. The polar half-cell also includes the ring mean in the bound. Use those bounds with a one-micrometre numerical margin to skip samples that cannot tie the best lower bound. Keep the closest range in a tie. The screen uses 2° spacing, while a full evaluation uses 0.5°, 720 azimuths, 2,202 ranges per azimuth, beginning at 20 m and extending to the 300 km cutoff.
- At the poles, the last half-cell transitions to the mean of the nearest latitude ring. This inferred height and the definition of local azimuth at a pole require care. The frame remains the DE421 Mean Earth/Polar Axis product frame. No change to the ephemerides, eclipse definitions, thresholds or electrical model. The native design path uses the new horizons, central-difference slope and the existing chord samples for links. Layouts requiring over 256 simultaneous ground regions are rejected. The facility map and standard Atlas studies keep their previous sources. Explicit project exports preserve the native evaluation choice. The local automatic draft retains only settings and facilities.
- [The assembled site](verify.log) has 17,032 files and 2,980,279,934 bytes. Upper bound per file 25,349,431 bytes. Versioned terrain gets public cache and read headers. Missing or corrupt data returns a rejected native job. An existing Atlas estimate is not relabelled. Fixed-size screen labels prevent the previous near-camera magnification of facility names. Nearby labels can overlap.

## What was checked

- 485 frontend tests passed and 11 were skipped in the default suite. Two production builds passed TypeScript and Vite with the existing large chunk warning. Oxlint reported 81 warnings, zero errors. Seventeen Python terrain tests passed with full-data checks enabled, including exact gutter comparisons against 24 local tiles. The downloader dry run found all four images. [Recovery](recovery.log) deliberately omitted the first region. The packer checked the originals and restored the missing block byte-identically. After extraction the kit verifier checked every compressed file and the preview URL probe passed.
- [Reference results](comparison.json) compare the actual production JavaScript implementation under Node 24 against the existing NumPy tracer reading the original images. Twelve positions including both poles, the 0° and 180° seams, and near-polar terrain gave equal ground and blocking distances across 8,640 bearings. Maximum absolute angle difference was below 6.4 × 10⁻¹⁰ degrees. Cold reads spanned 1.67–32.11 MB. Transfer order, cache and the requested location affect usage.
- Chromium with software WebGL passed [same origin](combined.json) and [separate origins](two-origins.json). The scripted path placed a non-example observer at 15° N, 180° E, opened Surface, traced and saved a full profile, evaluated the included two-component demonstration relocated to this site, checked link samples, saved the native result, toggled to Atlas, recalculated and restored the exported design. At this point the global grid is 2375.5 m and the bundled Atlas baseline is 2324.75 m. In the [fault test](corruption.json), changing one bit in the index produced a visible fallback, blocked the native table and allowed a successful retry with the real data. Rendered [terrain](terrain.png), [comparison](trace.png) and [design](design.png) were inspected.
- Numerical agreement checks two implementations of one sampled terrain model. It provides no independent validation of illumination percentages, communications performance, site safety, or terrain accuracy. Windows batch execution, real GPU and phone behavior, exhaustive optimizer choices, live Cloudflare deployment and the GitHub Actions service remain untested. A host check is required after publishing.

## Reproduce

From the repository root use the prepared site, ordinary frontend dependencies, Node 24, Python 3.12 and NumPy. For browser checks use Python Playwright with an installed Chromium browser. Set the site and data paths to the actual directories. For a new science kit without a receipt run the verified downloader first. The setup guide covers the standalone host workflow.

~~~powershell
$env:LUNAR_LOLA_DATA = Read-Host 'Science kit or 256ppd folder with receipt'
$site = Read-Host 'Full path to the prepared public-site'
npm.cmd test --prefix frontend
py -3.12 -B -m unittest discover -s tools/lola_tiles -p 'test_*.py' -v
py -3.12 -B development/run51/check.py "$env:LUNAR_LOLA_DATA" "$site/ldem256-v1" comparison-local.json
py -3.12 -B development/run51/browser.py "$site" "$site" ..\check-same --same --gpu
py -3.12 -B development/run51/browser.py "$site" "$site" ..\check-fault --same --gpu --fault
$env:VITE_LUNAR_STATIC = 'true'
$env:VITE_LUNAR_TERRAIN = 'http://127.0.0.1:8911'
npm.cmd run build --prefix frontend
py -3.12 -B development/run51/browser.py frontend/dist "$site" ..\check-cross --gpu
Remove-Item Env:VITE_LUNAR_TERRAIN
Remove-Item Env:VITE_LUNAR_STATIC
~~~

The final build above is for loopback testing only. Rebuild with self or the final HTTPS origin before publishing. Large raw data, generated terrain, authentication and working directories stay outside Git.
