// The software test verifies completeness. Run tools/check_earth_holdout.py
// separately to evaluate the frozen scientific agreement limits.
import {it, expect} from 'vitest'
import {readFileSync, writeFileSync} from 'node:fs'
import {
  readCurrentGlobalDem, readHistoricalGlobalDem, readPolarTerrain, readPatchIndex, readPatch,
} from '../lib/testData'
import {computeHorizon, discVisibleFraction} from '../lib/horizon'
import {skyAt, type Ephem} from '../lib/ephem'
import {patchesCovering, sourceHeight, type Terrain} from '../lib/terrain'
import {upVector} from '../lib/geo'

it.skipIf(process.env.LUNAR_HOLDOUT !== '1')('reruns both terrain representations on the fixed Earth holdout', () => {
  const qa = new URL('../../../qa/', import.meta.url)
  const reference = new URL('../engine/reports/validation_v091/maps.json', qa)
  const old = JSON.parse(readFileSync(reference, 'utf8'))
  const bin = readFileSync(new URL('holdout_ephem.bin', qa))
  const values = new Float32Array(bin.buffer, bin.byteOffset, bin.byteLength / 4)
  const ephem: Ephem = {
    t0Ms: Date.parse('2024-01-01T00:00:00Z'), stepS: 3600, count: values.length / 8,
    data: values, kernels: ['DE440s / supplied five kernels'],
  }
  const polar = readPolarTerrain()
  const index = readPatchIndex()!
  const patchCache = new Map<string, Terrain>()
  const coverage = new Map<string, number[]>()
  const results = []
  for (const [name, global] of [
    ['supplied-reference-browser', readHistoricalGlobalDem()],
    ['LUNAR-V1-native-global', readCurrentGlobalDem()],
  ] as const) {
    const rows = []
    for (const point of old.points) {
      const patches = patchesCovering(index, point.lat, point.lon).map(p => {
        if (!patchCache.has(p.id)) patchCache.set(p.id, readPatch(index, p.id))
        if (!results.length) {
          if (!coverage.has(p.id)) coverage.set(p.id, [])
          coverage.get(p.id)!.push(point.index)
        }
        return patchCache.get(p.id)!
      })
      const source = {terrains: [...patches, polar], global}
      const h = computeHorizon(source, point.lat, point.lon, {
        observerHeightM: 2, azStepDeg: .5, maxRangeKm: 300,
      })
      const elevation = sourceHeight(source, ...upVector(point.lat, point.lon)) + 2
      let count = 0
      for (let i = 0; i < ephem.count; i++) {
        const sky = skyAt(ephem, ephem.t0Ms + i * 3600000, point.lat, point.lon, elevation).earth
        if (discVisibleFraction(h, sky.az, sky.el, sky.radius) > 1e-12) count++
      }
      const predicted = count / ephem.count
      rows.push({
        index: point.index, lat: point.lat, lon: point.lon, reference: point.reference_earth,
        predicted, legacy_python: point.predicted.earth.any.available_fraction,
        error: predicted - point.reference_earth,
      })
      if (rows.length % 20 === 0) console.log(name, rows.length, '/185')
    }
    const errors = rows.map(r => r.error)
    const bias = errors.reduce((a, b) => a + b, 0) / errors.length
    const rms = Math.sqrt(errors.reduce((a, b) => a + b * b, 0) / errors.length)
    results.push({
      engine: name, rms, bias, status: rms <= .03 && Math.abs(bias) <= .01 ? 'PASS_RMS_AND_BIAS' : 'FAIL',
      rows,
    })
  }
  const output = {
    kind: 'Fixed Earth-map holdout cross-engine audit', epoch_start: '2024-01-01',
    hours: ephem.count, observer_m: 2, azimuth_spacing_deg: .5, radius_km: 300,
    criterion: 'any visible portion of Earth; hourly end excluded', limits: {rms: .03, absolute_bias: .01},
    results, points_covered_by_patch: Object.fromEntries(coverage),
    limitations: [
      'Reference map epoch and observer-height metadata still unresolved.',
      'Reference values are the original saved NASA samples. No pixels or thresholds were changed.',
      'Both runs use the same installed local and polar terrain, Moon-centred LT+S ephemerides and topocentric projection. Only the global fallback differs.',
      'Patch coverage records selected tiles. A selected tile need not set the limiting horizon.',
      'This comparison diagnoses agreement. Disagreement alone cannot identify a physical error.',
    ],
  }
  expect(results.every(r => r.rows.length === 185)).toBe(true)
  writeFileSync(process.env.LUNAR_HOLDOUT_OUT || new URL('earth_holdout_cross_engine.json', qa), JSON.stringify(output, null, 2))
  console.log(results.map(({engine, rms, bias, status}) => ({engine, rms, bias, status})))
}, 600000)
