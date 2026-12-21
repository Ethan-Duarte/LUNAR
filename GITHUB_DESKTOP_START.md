# GitHub Pages · Run 57

Use [the GitHub edition guide](GITHUB_RUN57.md) for this archive. It includes the prepacked Pages terrain. The following older instructions refer only to the original full-viewer source.

# Review Run 57 in GitHub Desktop

The [public site kit](PUBLIC_LOLA.md) works separately. No Git change is required to use the public Cloudflare link.

1. In History check your current baseline. The observed [GitHub main](https://github.com/Ethan-Duarte/LUNAR/commit/b28654ff5edd2c15a253e7ca24b0d056e282fcd5) is Run 49. Runs 50, 51, 52, 53, 54, 55 and 56 are also supported. Save newer edits separately. Use a clean review branch such as review/run57.
2. Extract LUNAR-Source-Run57.zip **elsewhere**. Copy the contents inside LUNAR including .github and other dotfiles over the checkout root only if your baseline matches. The overlay includes Runs 50 through 57. It only adds and updates files. Preserve .git and all local data. If the branch has advanced, reconcile changes in a separate review copy before updating your branch.
3. Alternatively, for a clean Run 56 checkout only (Git tree 3772a06399d376fa420ee79a18fe015a56f60d08), use the smaller patch beside the repository. Apply one method only.

~~~powershell
git apply --check --index ..\LUNAR-Run56-to-57.patch
if ($LASTEXITCODE -ne 0) { throw 'Check the baseline and local edits.' }
git apply --index ..\LUNAR-Run56-to-57.patch
~~~

4. Review changes and [test the build](TESTING.md). Keep the public-site output, generated kit, original IMG files and private checkpoint outside Git. Follow [optional GitHub configuration](PUBLIC_LOLA.md) if you want the GitHub-hosted viewer to use the same terrain.
5. Review before publication. Pushes to main and next can publish through the existing workflow.
