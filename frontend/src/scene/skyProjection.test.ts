import { expect, it } from 'vitest'
import { PerspectiveCamera, Vector3 } from 'three'
import { bodyVectors, skyAt } from '../lib/ephem'
import { azEl, localFrame, sitePosKm } from '../lib/geo'
import { readEphem } from '../lib/testData'
import { EARTH_AT_KM, SUN_AT_KM } from './SkyBodies'
import { skyDirection, skyLabel, skyPosition } from './skyProjection'

it('removes display-depth bias for a sample of the shipped ephemeris at Connecting Ridge', () => {
  const table = readEphem()
  const utc = Date.parse('2026-12-16T13:00:00Z')
  const lat = -89.4399, lon = 222.8524, metres = 1960
  const eye = new Vector3(...sitePosKm(lat, lon, metres))
  const sky = skyAt(table, utc, lat, lon, metres)
  const vectors = bodyVectors(table, utc)
  for (const [body, depth, oldDepth, biasDeg] of [
    ['sun', SUN_AT_KM, 19000, 5.237243],
    ['earth', EARTH_AT_KM, 13000, 7.402563],
  ] as const) {
    const old = new Vector3(...vectors[body]).setLength(oldDepth).sub(eye)
    const drawn = skyPosition(vectors[body], eye, depth).sub(eye)
    const angles = azEl(drawn.toArray(), localFrame(lat, lon))
    expect(angles.az).toBeCloseTo(sky[body].az, 9)
    expect(angles.el).toBeCloseTo(sky[body].el, 9)
    expect(old.angleTo(drawn) * 180 / Math.PI).toBeCloseTo(biasDeg, 5)
  }
})

it('matches the site sky calculator at the same eye, including real Earth parallax', () => {
  const table = {
    count: 2, t0Ms: 0, stepS: 3600, kernels: [],
    data: new Float32Array([0,1,0,149600000, 1,0,0,384400, 0,1,0,149600000, 1,0,0,384400]),
  }
  const vectors = bodyVectors(table, 0)
  for (const [lat, lon] of [[0,0], [-89.4399,222.8524], [70,-45], [90,105]]) {
    const eye = new Vector3(...sitePosKm(lat, lon, 1959))
    const sky = skyAt(table, 0, lat, lon, 1959)
    for (const body of ['sun', 'earth'] as const) {
      const dir = skyDirection(vectors[body], eye)
      const angles = azEl(dir.toArray(), localFrame(lat, lon))
      expect(angles.az).toBeCloseTo(sky[body].az, 9)
      expect(angles.el).toBeCloseTo(sky[body].el, 9)
    }
  }
})

it('keeps sky labels inside the viewport in front, behind and across the camera plane', () => {
  const camera = new PerspectiveCamera(40, 2, .1, 30000)
  for (const z of [-3e8, -1, 0, 1, 3e8]) {
    const right = skyLabel([3e7,0,z], camera, 800, 400)!
    expect(right.left).toBeGreaterThan(400)
    expect(right.left).toBeLessThan(800)
    expect(right.top).toBeCloseTo(200, 7)
    expect(skyLabel([-3e7,0,z], camera, 800, 400)!.left).toBeLessThan(400)
  }
  expect(skyLabel([0,0,1], camera, 800,400)).toBeNull()
  expect(skyLabel([0,0,-1], camera, 800,400)!.left).toBeGreaterThan(400)
})
