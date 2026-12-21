# Apollo 11 in the main scene

**Proposed pilot.** Stand where Armstrong photographed Eagle at Little West Crater, alternate between the historical scan and the live surface, then step sideways and see the lander move against the background. Keep both tied to the same Moon as the observer, ruler and planner. The pilot data below are extracted and checked. No model, photo projection or camera solution is active in this build.

## Why this site

The [LROC mission map](https://data.lroc.im-ldi.com/lroc/view_rdr/SHAPEFILE_APOLLO_11) places the hardware and photographs in the same projection as the [2 m NAC stereo terrain](https://data.lroc.im-ldi.com/lroc/view_rdr/NAC_DTM_APOLLO11). The entire camera-to-lander baseline is shorter than one global 256 px/° equatorial cell. The site product supplies roughly 30 intervals along it. This offers a useful check on how a near-surface planner presents range, occlusion and sky direction. The mission map shares its ground control with the terrain, so agreement between them alone cannot validate either one independently.

[Neil's panorama](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11pan1111231.html) ends at AS11-40-5961. [Pustynski and Jones, section 2.1.5](https://www.nasa.gov/wp-content/uploads/static/history/alsj/a11/a11Photogrammetry.html) document offsets within the panorama and place 5962 on the return walk. Use 5961 first and reserve 5962 for a second viewpoint.

## Numerical checks

The pinned files contain 68 Hasselblad records, some covering multiple exposures, and eight equipment records. Inverse equirectangular projection uses a sphere of radius 1,737,400 m, 1° N standard parallel and 180° E central meridian. Coordinates are positive north and east. The mapped LM descent stage at 0.67416145° N, 23.47315621° E is 0.494 m from the existing LUNAR catalog location. The mapped laser reflector differs by 1.031 m from the [NASA catalog](https://nssdc.gsfc.nasa.gov/planetary/lunar/lunar_sites.html). These are separations between tabulations, with possible rounding and reference frame effects. No submeter accuracy is inferred.

| Hasselblad record | Spherical distance to LM | Map bearing to LM, clockwise from grid north |
| --- | ---: | ---: |
| 5954–5961 | 60.02 m | 277.61° |
| 5962 | 37.05 m | 283.88° |

These bearings connect map locations. The lens axis, camera height and roll still need reconstruction. At the group position a bilinear DEM sample is 1.134 m below the sample at the LM center. The journal describes Armstrong as standing above the footpads. Neither sample locates a footpad. Four [local plane fits](ground.json) excluding successively larger central disks put the central DEM sample 0.51–0.75 m above the surrounding plane. Even with these substitutions the group sample is 0.39–0.62 m below that plane at the LM. A camera station group, a post-landing stereo surface and the footpads are distinct references. Terrain, hardware, stereo errors and the group location may all contribute. Preserve the sign discrepancy. Do not translate Eagle or alter the DEM to force agreement.

## Reproduce

Download the original [mapping ZIP](https://pds.lroc.im-ldi.com/data/LRO-L-LROC-5-RDR-V1.0/LROLRC_2001/EXTRAS/SHAPEFILE/APOLLO_11/APOLLO_11.ZIP), [GeoTIFF](https://pds.lroc.im-ldi.com/data/LRO-L-LROC-5-RDR-V1.0/LROLRC_2001/DATA/SDP/NAC_DTM/APOLLO11/NAC_DTM_APOLLO11.TIF) and [PDS label](https://pds.lroc.im-ldi.com/data/LRO-L-LROC-5-RDR-V1.0/LROLRC_2001/DATA/SDP/NAC_DTM/APOLLO11/NAC_DTM_APOLLO11.LBL) to one directory. Run with Python, NumPy and Pillow, adjusting relative input paths if needed.

~~~sh
python development/run56/site_control.py APOLLO_11.ZIP NAC_DTM_APOLLO11.TIF NAC_DTM_APOLLO11.LBL qa/apollo11
python development/run56/ground.py qa/apollo11
~~~

The extractor checks input SHA-256, projection, shape types, pixel scale, area convention and the half-cell offset against the label. It keeps the original 512 × 512 north-first float32 samples centered near Eagle, equipment and station records, two 31-point profiles and provenance. The rings use unweighted least squares in map metres about the LM. A synthetic tilted plane with a raised center checks each exclusion. Crop SHA-256 starts with 5cfb3f5e. The private checkpoint includes the three derived files in development/pilot56. Normal users need none of these downloads.

## Next test before rendering a historical reconstruction

1. Compare the 0.5 m M150361817 orthophoto and confidence layer to the mapped descent stage and reflector. Reserve independent check landmarks. Establish support under the feet rather than attaching the model to the center sample. Check map axes, local tangent basis, vertical datum and catalog frame.
2. Fit the pose and intrinsics of the individual 5961 scan against documented fiducials, hardware and terrain. Use an EVA-era model including the ascent stage. Record residuals in pixels and angle against withheld features and test the same fixed geometry from 5962. Report errors as camera and ground assumptions vary. Avoid content warping.
3. Stream local terrain in the existing viewer with an explicit transition to the global surface. Preserve scientific elevation access as a separate versioned choice. Show photo opacity and a return-to-station control. Historical sunlight requires a verified mission time and ephemeris coverage. Keep modern timeline lighting distinct until that is available.

This is a medium-sized registration experiment followed by a larger rendering change. Its value is a documented test of near-field geometry against real EVA photography. It cannot certify predicted illumination or surface traversability.
