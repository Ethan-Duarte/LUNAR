import { Camera, Vector3 } from 'three'
import type { Vec3 } from '../lib/geo'

/** Both arguments use Moon-centred Cartesian km. Subtract the true camera
 * position before scaling a body into the drawable depth range. */
export function skyDirection(body: Vec3, eye: Vector3) {
  return new Vector3(...body).sub(eye).normalize()
}

export function skyPosition(body: Vec3, eye: Vector3, displayDepthKm: number) {
  return skyDirection(body, eye).multiplyScalar(displayDepthKm).add(eye)
}

/** Bearing in CSS pixels about the camera's forward axis. The orthographic
 * component gives a well-defined turn direction even for a body behind us. */
export function skyLabel(body: Vec3, camera: Camera, width: number, height: number) {
  const direction = skyDirection(body, camera.position).applyQuaternion(camera.quaternion.clone().invert())
  const dx = direction.x * camera.projectionMatrix.elements[0] * width / 2
  const dy = -direction.y * camera.projectionMatrix.elements[5] * height / 2
  const padX = Math.min(48, width * .25)
  const padY = Math.min(92, height * .32)
  const limitX = width / 2 - padX
  const limitY = height / 2 - padY
  if (limitX <= 0 || limitY <= 0) return null
  const edge = Math.max(Math.abs(dx) / limitX, Math.abs(dy) / limitY)
  const divisor = Math.max(edge, -direction.z)
  if (divisor < 1e-8) return null // Directly behind the eye, no unique bearing.
  let x = dx / divisor
  const y = dy / divisor
  let angle = Math.atan2(dy, dx)
  let arrowRight = dx > 0
  if (-direction.z > edge) {
    // Place the label next to an on-screen disc instead of over its centre.
    arrowRight = x + 68 >= limitX || (x < 0 && x - 68 >= -limitX)
    x += arrowRight ? -68 : 68
    x = Math.max(-limitX, Math.min(limitX, x))
    angle = arrowRight ? 0 : Math.PI
  }
  return { left: width / 2 + x, top: height / 2 + y, angle, arrowRight }
}
