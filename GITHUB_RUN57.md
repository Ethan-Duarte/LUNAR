# Run 57 on GitHub Pages

This edition keeps the Run 57 viewer, planner and scientific tools together under the existing Pages URL. It serves global terrain directly from this repository. Visitors never need a Cloudflare connection, a NASA download or a Python installation to use the GitHub edition.

## First look on Windows

Place **LUNAR-GitHub-Run57-Viewer.zip** and **LUNAR-GitHub-Run57-LOLA.zip** together, outside the repository. The first contains code and WAC imagery. The second contains the two global terrain layers. From that folder run the following in PowerShell. Choose a new output folder each time.

~~~powershell
$stage = Join-Path $PWD 'Run57-Review'
if (Test-Path -LiteralPath $stage) { throw 'Choose a new empty extraction folder.' }
$ErrorActionPreference = 'Stop'
Expand-Archive -LiteralPath .\LUNAR-GitHub-Run57-Viewer.zip -DestinationPath $stage
Expand-Archive -LiteralPath .\LUNAR-GitHub-Run57-LOLA.zip -DestinationPath $stage -Force
Set-Location (Join-Path $stage 'LUNAR')
~~~

Open that inner **LUNAR** folder. With Node.js 24 installed, double-click **PREVIEW-GITHUB.bat**. It installs dependencies using the lockfile, builds locally, verifies every terrain and imagery file and opens the viewer on the loopback interface at port 8858. Internet access is needed for the initial npm installation. No upload takes place. Opening index.html from File Explorer will bypass the HTTP server the workers need.

To try the live handoff when your full viewer is ready, open PowerShell in that folder and run

~~~powershell
$env:LUNAR_FULL_URL = Read-Host 'Verified full viewer URL, starting with https://'
.\PREVIEW-GITHUB.bat
~~~

For a persistent link use the repository variable below. The PowerShell variable affects only your current session.

## Update the existing site

1. Check the full Run 57 **production** address using 03-Check-Live.bat in the separate LUNAR-Global-Run57 kit. Check the globe and a native trace in a private browser window too. Use the stable public HTTPS origin with no path or credentials. If it is not ready, leave the variable unset. The GitHub viewer then explains its resolution without advertising an unverified address.
2. Open [Actions variables](https://github.com/Ethan-Duarte/LUNAR/settings/variables/actions). Add **LUNAR_FULL_URL** as a repository variable. Paste just the verified public origin. This value appears in the browser. Never put a token in it. The older LUNAR_TERRAIN_URL setting is unused by this Pages build.
3. In GitHub Desktop save any work and fetch the current main branch. Create a clean branch named **review/github-run57**. Both main and next can deploy. Copy the **contents** of the extracted LUNAR folder into the repository root, including .github, .gitattributes, frontend, tools and pages-data. Preserve .git. Keep the ZIP, private checkpoint, raw IMG files, public-site and generated builds out of the repository. If main has moved beyond the inspected [baseline](https://github.com/Ethan-Duarte/LUNAR/commit/b28654ff5edd2c15a253e7ca24b0d056e282fcd5), inspect overlapping edits before replacing files.
4. Review and commit on the branch. Push that branch when ready. A pull request to main runs the tests and build without publishing. In [Settings → Pages](https://github.com/Ethan-Duarte/LUNAR/settings/pages) select **GitHub Actions** as the source. Merge only after review. A main push runs **Test and publish LUNAR**. To change a URL later, change the variable and run that workflow again on main.
5. After deployment open the **Pages URL from Actions** in a fresh tab. Check the destination host and try **Stay on GitHub**. Reopen with the 64 px/° badge. In Advanced → Observe place an observer at 15° N, 180° E, height 2 m. Open **Compare native global terrain** and trace the 720 horizons. The verified grid should read LDEM_64 V3.1 and the elevation should round to 2370.4 m. In Advanced → Base load the example, enable **Use global LOLA for this design** and evaluate. Verify that the 64 px/° analysis completes. A request for lunar-build.json relative to the site root identifies the edition.

The popup appears once per tab session upon dismissal and can always be reopened. A new destination gets its own notice. With storage disabled it can appear again on reload. No automatic redirect. To remove a stale migration link, clear the variable and rebuild. To roll back code, revert the reviewed merge and let the main workflow republish.

## Scientific scope

| Feature | GitHub edition |
|---|---|
| Global native elevation | NASA LRO LOLA LDEM_64 V3.1, 23,040 × 11,520. Pixel centers, east-positive, north first. Signed half-meter samples relative to 1,737,400 m. Mean Earth/Polar Axis of DE421. |
| Global display | 16, 32 and 64 px/° levels. The upper level uses the native height tiles. WAC imagery is independent. All 1,200 Run 57 WAC tiles remain. |
| Regional views | The resident south-polar survey, existing regional Atlas terrain and Apollo 11 site terrain retain their own sampling. Regional display detail does not change the native global solver. |
| Visibility | Same Run 57 sky and time models, criteria, finite discs, 720 azimuths and 300 km maximum search. Observe starts with Atlas. Choose the global comparison for LDEM_64. |
| Base | The optional global solver uses this grid for slopes, links and skylines. Placement preview stays on Atlas. Exported source records carry the edition and index hash. |
| Exploration | Basic and Advanced, timeline, site controls, globe tilt, path and area ruler, Apollo 11 photographs, comparisons, power and communications remain available. |

The row spacing is about 474 m compared with about 118 m for LDEM_256. The products also come from different archive releases. Narrow ridges can disappear or shift. Local slope, power windows and Earth visibility can change in either direction. Grid interpolation cannot recover missing relief. Use regional terrain where appropriate. Both builds provide exploratory screening. Numerical agreement on one grid does not establish real-world visibility, landing safety or radio performance. [Data provenance and checks](development/pages57/README.md).

## Maintainer notes

The GitHub build is **npm run build:pages** in frontend. The normal build and the [full viewer kit](PUBLIC_LOLA.md) remain separate. The workflow verifies the files against tools/pages-files.json, copies only reviewed data into the site and refuses a site of 1,000,000,000 bytes or more. [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) apply to the published site, with a separate source repository recommendation and a soft bandwidth limit. Check usage after deployment. Avoid versioning repeated large datasets. The preview branch shares identical assets with stable and aborts if their unversioned files conflict. Use a local preview in that case.

[Repository variables](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-variables) are read at build time. The popup ignores non-HTTPS, same-origin, credentialed and path-bearing destinations. URL syntax alone cannot establish ownership. A live check is required before announcing a migration.
