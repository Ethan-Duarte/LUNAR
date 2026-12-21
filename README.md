# LUNAR · Field Atlas 2.0 RC1

## Run 57 · GitHub Pages

[Preview and publish the GitHub edition](GITHUB_RUN57.md). The included global 64 px/° LOLA dataset works independently of the full viewer. Use PREVIEW-GITHUB.bat on Windows. The public migration notice reads LUNAR_FULL_URL from repository variables. [Verification and resolution limits](development/pages57/README.md).

## Full viewer and external hosting · Run 57

Start at http://127.0.0.1:8857/?run=57 after [local setup](PUBLIC_LOLA.md). The South pole view retains a stationary terrain mesh and polar height textures during rotation. In Globe choose Horizon or Shift-drag up. Right-drag a line, click to add vertices and select the first vertex for area. Under Sites, open Apollo 11 to compare two NASA photographs with a georeferenced terrain model in the main canvas. [Implementation and validation](development/run57/README.md).

The global WebGL viewer streams nearby terrain without requiring an observer. The south-polar survey overlaps fixed display grids with circular transitions. Visual shading and analysis remain independent.

Start with [the Windows upgrade](PUBLIC_LOLA.md). Upgrade.bat reads the Run 51, 52, 53, 54, 55 or 56 public-site and builds a new site. Serve ldem256-v1, display-v1 and wac-v1. The kit carries 1,200 WAC tiles. Keep those generated files outside Git. [Coverage evidence, browser tests and limits](development/run57/README.md).

[Set up the public site](PUBLIC_LOLA.md) from the prebuilt kit or compile it here. The combined site streams LDEM_256 on demand and calculates native horizons in the browser. Use Advanced → Observe → Compare native global terrain or Advanced → Base → Use global LOLA for this design. The original Atlas and higher-resolution local maps remain available. [Tests, measurements and limits](development/run51/README.md).

**Lunar Utility for Navigation, Analysis, & Reconnaissance**

Explore lunar terrain, compare potential sites and test how power and communications change over time. Basic mode covers the globe, local surface views and mission history. Advanced mode exposes terrain horizons, solar and Earth visibility, eclipse timing and connected base layouts.

## Run locally

Use Node.js 24, npm and Python 3.12 from the repository root. The browser viewer includes its working terrain and sky data.

```sh
npm ci --prefix frontend
npm run build --prefix frontend
python run_atlas.py --no-engine --open-browser
```

For development, use `npm run dev --prefix frontend`. For the standalone ZIP and the optional Python study engine, see [Start here](START_HERE.md). A source checkout needs a build or development server. The separately packaged portable viewer opens directly from disk.

## Run 50 · 18 December 2026

- Advanced → Observe → Global terrain examples shows two original LDEM_256 extracts with stored 2 m horizons. To use the full grid, see [Local LOLA](tools/lola_tiles/README.md). Up to 256 pixels per degree are loaded on demand. Base calculations retain their declared terrain.
- At Connecting Ridge, open Check nearby terrain → Compare Earth at 60 m. See [the interactive report](docs/LUNAR-Validation-Run50.html) after downloading the HTML, or Advanced → LUNAR science → Validation & sources for the evidence inside the viewer. The [Run 49 record](docs/LUNAR-Validation-Run49.html) preserves the original controls.
- In Advanced → Base try [these two placement cases](examples/README.txt). A sampled link that changes sign after subdivision is excluded. The powered task preview checks a proposed load against energy reserve and optional Earth or DSN geometry, and offers the next qualifying start if one exists.

## What has been checked

With the 60 m crop at 2 m the original 185 Earth-map sites meet the 3 pp RMS and 1 pp absolute bias limits. The 192 additional sites miss them at 3.148 and +1.052 pp. At surface height both sets pass. The reference height is unspecified. A separate comparison of 5,760 direction samples with JPL on a common skyline is a geometry check. The WAC camera comparison measures agreement with an optical proxy. Use LUNAR for research and screening.

## Review and verification

- [Tests](TESTING.md) and [scientific limits](SCIENCE_STATUS.md)
- [Model assumptions](ENGINEERING.md) and [architecture](ARCHITECTURE.md)
- [Credits](NOTICE), [license](LICENSE) and [third-party licenses](THIRD_PARTY_LICENSES.txt)
- [Branches and Pages](GITHUB_DESKTOP_START.md)

The repository includes the regression inputs used by the viewer. The separate development checkpoint holds historical experiments, acquisition receipts and the machine queue. References in older notes to files outside this source tree refer to that archive.
