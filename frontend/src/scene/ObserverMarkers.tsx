/** Selectable, screen-size observer reticles. The ground still occludes the far side. */
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as T from 'three'
import { sitePosKm } from '../lib/geo'
import { SITE_COLORS, useStore, type Pin } from '../store'
import { insideDisc, MARKER } from './markers'

function reticle() {
  const size = 64
  const pixels = new Uint8Array(size * size * 4)
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const x = col + .5 - size / 2
      const y = row + .5 - size / 2
      const r = Math.hypot(x, y)
      const ring = Math.abs(r - 19) < 2.5
      const tick = r < 31 && r > 15 && Math.min(Math.abs(x), Math.abs(y)) < 2
      const value = ring || tick || r < 4.5 ? 255 : 5
      const alpha = value === 255 ? 255 : r < 24 ? 125 : 0
      pixels.set([value, value, value, alpha], 4 * (row * size + col))
    }
  }
  const texture = new T.DataTexture(pixels, size, size)
  texture.minFilter = texture.magFilter = T.LinearFilter
  texture.needsUpdate = true
  return texture
}

/** A billboard centred exactly at ground level sinks its lower half into the
 * mesh at oblique angles. Offset the UI along the line of sight, preserving
 * its screen centre without raising the physical observer or disabling depth. */
export function reticlePosition(ground: T.Vector3, eye: T.Vector3, diameter: number) {
  const toEye = eye.clone().sub(ground)
  const cosine = toEye.clone().normalize().dot(ground.clone().normalize())
  const offset = cosine <= 0 ? 0 : Math.min(.08, diameter * .55 / Math.max(.25, cosine))
  return ground.clone().addScaledVector(toEye, offset)
}

function Observer({ pin, elevation, active, texture }: {
  pin: Pin
  elevation: number
  active: boolean
  texture: T.DataTexture
}) {
  const sprite = useRef<T.Sprite>(null)
  const camera = useThree(s => s.camera)
  const height = useThree(s => s.size.height)
  const unitsPerPixel = 2 / (camera.projectionMatrix.elements[5] * Math.max(1, height))
  const size = (active ? 26 : 20) * unitsPerPixel
  const ground = new T.Vector3(...sitePosKm(pin.lat, pin.lon, Number.isFinite(elevation) ? elevation : pin.hM))
  useFrame(() => {
    sprite.current?.position.copy(reticlePosition(ground, camera.position, size))
  })
  return (
    <sprite ref={sprite} scale={[size, size, 1]} userData={MARKER}
      frustumCulled={false} renderOrder={active ? 2 : 1}
      onClick={event => {
        if (event.delta > 4 || !insideDisc(event)) return
        event.stopPropagation()
        useStore.getState().setActivePin(pin.id)
      }}>
      <spriteMaterial map={texture} sizeAttenuation={false} color={SITE_COLORS[pin.slot]}
        transparent depthWrite={false} toneMapped={false} opacity={active ? 1 : .88} />
    </sprite>
  )
}

export function Markers({ pins, elevation }: {
  pins: Pin[]
  elevation: (latitude: number, longitude: number) => number
}) {
  const texture = useMemo(reticle, [])
  useEffect(() => () => texture.dispose(), [texture])
  const selected = useStore(s => s.activePin)
  return pins.map(pin => <Observer key={pin.id} pin={pin} active={selected === pin.id}
    texture={texture} elevation={elevation(pin.lat, pin.lon)} />)
}
