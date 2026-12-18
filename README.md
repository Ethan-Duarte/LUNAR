# LUNAR · Field Atlas 2.0 RC1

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

## What has been checked

The Run 48 viewer distinguishes the visible portion of Earth from clearance of its centre. The [Run 49 validation report](docs/LUNAR-Validation-Run49.html) opens locally after download. It covers a two-site comparison with JPL Horizons, a south-polar camera study and six global elevation controls. No full-resolution terrain cache is required for the app.

All 5,760 comparisons retained the same hidden, half-disc and centre classifications with a shared terrain horizon. The separate 185-site Earth visibility test still exceeds its RMS and bias limits. Camera brightness is an optical proxy. Treat site rankings and power estimates as exploratory results.

## Review and verification

- [Tests](TESTING.md) and [scientific limits](SCIENCE_STATUS.md)
- [Model assumptions](ENGINEERING.md) and [architecture](ARCHITECTURE.md)
- [Credits](NOTICE), [license](LICENSE) and [third-party licenses](THIRD_PARTY_LICENSES.txt)
- [Branches and Pages](GITHUB_DESKTOP_START.md)

The repository includes the regression inputs used by the viewer. The separate development checkpoint holds historical experiments, acquisition receipts and the machine queue. References in older notes to files outside this source tree refer to that archive.
