# Run 57 · 18 December 2026

- South pole keeps a fixed mesh and resident polar height grids through local camera rotation. [See the browser comparison and limits](development/run57/README.md).
- In Globe, use Horizon or Shift-drag vertically to tilt. Overhead restores a centered view.
- Extend a measurement by clicking more vertices. Close on the first point to see perimeter and spherical area. Use Backspace to undo.
- In Sites, compare Apollo 11 frames 5961 and 5962 with mapped equipment on local LROC terrain. Both photographs share the main viewer. The skyline aligns more closely than the feet of the lander.

# Run 56 · 18 December 2026

- Globe keeps compatible geometry through rotation. A wider ring of elevation pages protects detail during drags. Photo requests account for the actual viewing cone. [See the recorded comparison](development/run56/README.md).
- Right-drag or choose Measure to place two endpoints on the Moon. Rotate to inspect the arc. Clear it with Escape. Surface pan is now Alt + right-drag. The distance uses the lunar reference sphere.
- Upgrade a [previous viewer](PUBLIC_LOLA.md) into a fresh directory and check R56 on port 8856. Existing terrain, planner outputs and scientific assumptions are unchanged.
- The [Apollo 11 research pilot](development/run56/APOLLO11.md) has a reproducible terrain and equipment comparison. Historical camera matching is still experimental.

# Run 55 · 18 December 2026

- Globe now keeps nearby height tiles and compatible terrain meshes during camera moves. Sunlight now adds on-demand LROC image detail over the Sea of Tranquility and other low and middle latitudes. A damaged image tile leaves elevation rendering available.
- Use [the viewer kit](PUBLIC_LOLA.md) on port 8855 and check R55. Upgrade retains the old installation. [Test results](development/run55/README.md) include the matched Run 54 comparison. Planning calculations are unchanged.

# Run 54 · 18 December 2026

- Added terrain-relative Globe navigation, a core-locked orbit, collision guards and a stereographic north display. Retired the old square renderer switch. Preview on port 8854 and look for R54.
- [Upgrade guide](PUBLIC_LOLA.md) and [verification](development/run54/README.md). Public rendering uses the new grid. Native observation calculations stay on the existing grids.

# Run 53 · 18 December 2026

- Switched the public 3D viewer to full-view terrain streaming. Cameras can pan across the old Run 52 detail boundary without a marker. The renderer promotes complete sets and uses the atlas when coverage is unavailable.
- Added display levels, a reversible-by-retention upgrade from an existing public-site, and [coverage tests](development/run53/README.md). Native horizon and planner calculations continue to use separate data.

# Run 51 · 18 December 2026

- Added a verified static terrain pack, browser horizons and native terrain evaluations for connected designs. Preserved the local Python and Atlas options.
- Added a host kit with preparation, preview, recovery and post-deployment checks. GitHub Actions accepts a public terrain URL. Limited the size of close-range facility labels.
- [Evidence and known limits](development/run51/README.md) include the comparison against the original images.

# Run 50 · 18 December 2026

- Added a local whole-Moon terrain service, file-viewer native examples, height blending during camera motion and matched globe edges.
- Added the 60 m Earth check, nearby obstruction warning, optical comparison, and a reproducible 377-cell report.
- Added task timing, energy and optional contact checks. Refined interfacility sightlines and made the cable reference stable across reordered inputs.

# Field Atlas 2.0 RC1 · 18 December 2026

- Updated the globe and surface viewer, historical catalogue, terrain assets and portable build.
- Added checks for base layouts and separate reporting of full darkness and time below a solar threshold.
- Distinguished partial Earth exposure from centre clearance and added local terrain sensitivity checks.
- Included the offline Run 49 validation report. The long Earth agreement test remains outside tolerance.

## Earlier releases


V1.9.1: dark display fill separated from automatic exposure; Inspect response retained. Native global LOLA processing reproduced directly from NASA with source/output hashes. Obsolete release guides consolidated; source credits and dependency licenses retained.

V1.8–V1.9: replacement active rendering and browser-calculation implementations, regenerated NASA ephemerides and new release/reference checks. Earlier implementation history remains in git and the QA record.
