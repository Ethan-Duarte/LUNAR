# Open LUNAR

For shared global LOLA use [the public setup guide](PUBLIC_LOLA.md). A prepared site serves the app and data without any local science tools on a visitor’s computer. The separate offline instructions below still apply to the Run 50 portable package.

The standalone distribution is **LUNAR-Portable.zip**. Extract the complete archive and double-click **LUNAR/index.html**. No upload, server, Git checkout, terminal or package installation is needed. Keep the entire folder together. Read START_HERE.txt in that folder.

## Global elevation and reference studies

The published portable package is named LUNAR-Portable-Run50.zip. Its two sample comparisons, scientific checks and base design examples run without a server. For local full-Moon data, double-click START_GLOBAL_LOLA.bat and select the science kit containing data/lola/256ppd. [Other platforms and exact requirements](tools/lola_tiles/README.md). A source checkout needs a frontend build before the optional launcher can serve it.

## Rebuild the standalone edition from source

Run from the project root with Node.js, npm and Python 3.10 or later installed. Use the pinned lockfile. Only dependency installation needs network access.

```sh
npm ci --prefix frontend
python tools/package_portable.py
```

The output appears in the project root. The packager bundles its own module, fonts, workers and locally readable data. Do not open a raw source HTML file or a Vite intermediate file directly.

## Develop or use the separate Python engine

```sh
npm test --prefix frontend
npm run build --prefix frontend
python run_atlas.py --self-test
python run_atlas.py --no-engine --open-browser
```

Use the printed localhost address for that build. The Python study service is optional. To enable it in a separate Python environment, install the requirements, acquire the official kernels and start the science launcher.

```sh
python -m pip install -r engine/requirements.txt
python engine/scripts/download_kernels.py
python engine/scripts/check_kernels.py
python run_atlas.py --open-browser
```

Check the paths and options with `python run_atlas.py --help`. Kernel downloads and terrain outside the bundled examples can require network access. Run Python engine tests from the engine directory. See [the validation report](docs/LUNAR-Validation-Run49.html) and [RC1 build checks](development/rc1/VERIFICATION.md). Keep your existing worktree intact and inspect the proposed changes before adopting them.
