# Working with GitHub Desktop

The repository root contains frontend, engine, qa, tools and the .github folder. Keep the existing Git checkout and preserve all private edits. The source archive excludes the .git directory.

For this release, start from a clean copy of main at fcd2ca21d15139508def92629033a7b39a76c09a. Create a branch named review/run49. Apply the supplied binary patch from the repository root, or copy the contents of the LUNAR source folder including dotfiles into that clean branch. Use one method only. The patch handles these four retired paths. With a manual copy remove them explicitly.

- `frontend/public/data/globe/moon_dem_4k.png`
- `frontend/public/data/patches/crest_reference.json`
- `frontend/public/data/patches/patch_testvectors.json`
- `frontend/public/data/terrain/horizon_testvectors.json`

Review the diff, including retired files, before committing. Run the checks in TESTING.md. Push the review branch only when ready. Pushes to main and next can deploy GitHub Pages. The next branch publishes a preview alongside the main build. Opening a pull request runs tests and a build. A separate manual workflow runs the Earth comparison.
