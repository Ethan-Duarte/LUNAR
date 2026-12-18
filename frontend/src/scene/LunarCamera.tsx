/** Great-circle flight with a local orbit target on arrival. World units are km. */
import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { OrbitControls as Controls } from 'three-stdlib'
import * as T from 'three'
import { useStore, type ViewGoal } from '../store'
import { R_KM, upVector, localFrame, sitePosKm, latLonOf } from '../lib/geo'
import { heightfieldHit } from './pickRay'

type Elevation = (latitude: number, longitude: number) => number
interface Pose {
  eye: T.Vector3
  target: T.Vector3
  up: T.Vector3
}

function terrainMetres(elevation: Elevation | undefined, lat: number, lon: number, fallback: number) {
  const height = elevation?.(lat, lon) ?? fallback
  return Number.isFinite(height) ? height : fallback
}

export function lunarCameraPose(goal: ViewGoal, current: T.Vector3, elevation?: Elevation, aspect = 1): Pose {
  if (goal.kind === 'pole') {
    return {
      eye: new T.Vector3(260, -180, -R_KM - 330),
      target: new T.Vector3(0, 0, -R_KM),
      up: new T.Vector3(0, 0, -1),
    }
  }
  if (goal.kind === 'globe') {
    const direction = goal.lat === undefined
      ? current.clone().normalize()
      : new T.Vector3(...upVector(goal.lat, goal.lon ?? 0))
    // Keep the same disk-to-short-axis ratio on a tall canvas. The sphere
    // silhouette has tangent R / sqrt(distance² - R²).
    const side = T.MathUtils.clamp(aspect, .2, 1)
    const distance = Math.min(20000, R_KM * Math.sqrt(1 + (3.2 ** 2 - 1) / (side * side)))
    return { eye: direction.multiplyScalar(distance), target: new T.Vector3(), up: new T.Vector3(0, 0, 1) }
  }
  const axes = localFrame(goal.lat, goal.lon)
  const up = new T.Vector3(...axes.u)
  const height = terrainMetres(elevation, goal.lat, goal.lon, goal.hM)
  const ground = new T.Vector3(...sitePosKm(goal.lat, goal.lon, height))
  const side = current.clone().sub(ground).projectOnPlane(up)
  if (side.lengthSq() < 1e-6) side.set(...axes.n)
  side.normalize()
  const near = goal.kind === 'approach'
  return {
    eye: ground.clone().addScaledVector(up, near ? 1.2 : 26).addScaledVector(side, near ? 4 : 48),
    target: ground,
    up,
  }
}

function orientation(pose: Pose) {
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(pose.eye, pose.target, pose.up))
}

/** Transport the camera frame along the arc before interpolating the residual
 * tilt/roll. Interpolating the up vector alone can flip the view at a pole. */
export function flightPath(start: Pose, end: Pose) {
  const radial = start.eye.clone().normalize()
  const arc = new T.Quaternion().setFromUnitVectors(radial, end.eye.clone().normalize())
  const initial = orientation(start)
  const final = arc.clone().invert().multiply(orientation(end))
  const clearance = Math.min(700, start.eye.distanceTo(end.eye) * .15)
  const angularSize = (radius: number) => Math.asin(Math.min(1, R_KM / radius))
  const startAngle = angularSize(start.eye.length())
  const endAngle = angularSize(end.eye.length())
  return (t: number): Pose => {
    if (t === 0) return start
    if (t === 1) return end
    const rotation = new T.Quaternion().slerp(arc, t)
    const radius = T.MathUtils.lerp(start.eye.length(), end.eye.length(), t) + Math.sin(Math.PI * t) * clearance
    const eye = radial.clone().applyQuaternion(rotation).multiplyScalar(radius)
    const frame = rotation.multiply(initial.clone().slerp(final, t))
    // The disk shrinks rapidly when departing an oblique surface view.
    // Keep the Moon in frame while preserving both endpoint orientations.
    const visible = Math.min(1, angularSize(radius) / T.MathUtils.lerp(startAngle, endAngle, t))
    const forward = new T.Vector3(0, 0, -1).applyQuaternion(frame)
    const inward = eye.clone().normalize().negate()
    const recenter = new T.Quaternion().setFromUnitVectors(forward, inward)
    frame.premultiply(new T.Quaternion().slerp(recenter, 1 - visible))
    const range = T.MathUtils.lerp(start.eye.distanceTo(start.target), end.eye.distanceTo(end.target), t)
    const target = new T.Vector3(0, 0, -range).applyQuaternion(frame).add(eye)
    return { eye, target, up: new T.Vector3(0, 1, 0).applyQuaternion(frame) }
  }
}

interface Flight {
  start: Pose
  poseAt: ReturnType<typeof flightPath>
  elapsed: number
  duration: number
  seq: number
}

function resumeOrbit(ctl: Controls) {
  const globe = ctl.target.lengthSq() < 1
  ctl.minDistance = globe ? R_KM + 1 : .002
  ctl.enablePan = !globe
  ctl.maxPolarAngle = globe ? Math.PI : Math.PI / 2
  ctl.enabled = true
}

export function LunarCamera({ elevation }: { elevation?: Elevation }) {
  const { camera, invalidate } = useThree()
  const controls = useRef<Controls>(null)
  const goal = useStore(s => s.view)
  const flight = useRef<Flight | null>(null)
  const last = useRef<{ camera: T.Camera; seq: number; end: Pose } | null>(null)

  useEffect(() => {
    const ctl = controls.current
    if (!ctl) return
    const previous = last.current
    if (previous?.camera === camera && previous.seq === goal.seq) {
      // A new height tile arrived. Preserve flight progress or the user's
      // current orbit and pan, even if a different site's data finished last.
      if (goal.kind === 'globe' || goal.kind === 'pole') return
      const end = lunarCameraPose(goal, previous.end.eye, elevation)
      const offset = end.target.clone().sub(previous.end.target)
      if (offset.lengthSq() < 1e-16) return
      if (flight.current) {
        flight.current.poseAt = flightPath(flight.current.start, end)
      } else if (ctl.target.distanceToSquared(previous.end.target) < 1e-10) {
        ctl.target.add(offset)
        camera.position.add(offset)
      }
      previous.end = end
      invalidate()
      return
    }

    const start = { eye: camera.position.clone(), target: ctl.target.clone(), up: camera.up.clone() }
    const end = lunarCameraPose(goal, start.eye, elevation, camera instanceof T.PerspectiveCamera ? camera.aspect : 1)
    const distance = start.eye.distanceTo(end.eye)
    const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
    const duration = reduced ? .001 : T.MathUtils.clamp(Math.log1p(distance) * .22, .8, 2.8)
    last.current = { camera, seq: goal.seq, end }
    flight.current = { start, poseAt: flightPath(start, end), elapsed: 0, duration, seq: goal.seq }
    // Flush residual drag inertia now. Otherwise it resumes at the destination.
    ctl.enabled = false
    ctl.enableDamping = false
    ctl.update()
    ctl.enableDamping = true
    invalidate()
  }, [goal, camera, elevation, invalidate])

  useEffect(() => {
    const ctl = controls.current
    const element = ctl?.domElement
    if (!ctl || !element) return
    // OrbitControls ignores its own start event while disabled. Capture the
    // initiating gesture first so it can also steer the interrupted flight.
    const interrupt = () => {
      if (!flight.current) return
      flight.current = null
      // The tween's target may be in empty space. Retain the bearing while
      // anchoring the next manual orbit on the ground under the view centre.
      const eye = camera.position
      const bearing = ctl.target.clone().sub(eye).normalize()
      const distance = heightfieldHit(eye, bearing, R_KM, (x, y, z) => {
        const { lat, lon } = latLonOf([x, y, z])
        return terrainMetres(elevation, lat, lon, 0) * .001
      })
      if (distance !== null && distance > .002) ctl.target.copy(eye).addScaledVector(bearing, distance)
      resumeOrbit(ctl)
      invalidate()
    }
    element.addEventListener('pointerdown', interrupt, true)
    element.addEventListener('wheel', interrupt, { capture: true, passive: true })
    return () => {
      element.removeEventListener('pointerdown', interrupt, true)
      element.removeEventListener('wheel', interrupt, true)
    }
  }, [camera, elevation, invalidate])

  useFrame((_, dt) => {
    const ctl = controls.current
    if (!ctl) return
    const move = flight.current
    if (move) {
      move.elapsed = Math.min(move.duration, move.elapsed + Math.min(.12, dt))
      const fraction = move.elapsed / move.duration
      const pose = move.poseAt(fraction * fraction * (3 - 2 * fraction))
      camera.position.copy(pose.eye)
      camera.up.copy(pose.up)
      ctl.target.copy(pose.target)
      camera.lookAt(ctl.target)
      if (fraction === 1) {
        flight.current = null
        resumeOrbit(ctl)
        ctl.update()
        useStore.getState().setArrived(move.seq)
      }
      invalidate()
    }
    const point = latLonOf(camera.position.toArray())
    const surface = R_KM + terrainMetres(elevation, point.lat, point.lon, 0) * .001
    if (camera.position.length() < surface + .002 - 1e-9) {
      camera.position.setLength(surface + .002)
      camera.lookAt(ctl.target)
      invalidate()
    }
    if (camera instanceof T.PerspectiveCamera) {
      const near = T.MathUtils.clamp((camera.position.length() - surface) * .02, .0001, 2)
      if (Math.abs(camera.near - near) > .00001) {
        camera.near = near
        camera.updateProjectionMatrix()
      }
    }
    // Update before the same-frame sky, compass and observer marker callbacks.
    camera.updateMatrixWorld()
  }, -.5)

  return <OrbitControls ref={controls} makeDefault enableDamping dampingFactor={.12}
    minDistance={.002} maxDistance={20000} zoomSpeed={.75} rotateSpeed={.65}
    screenSpacePanning={false} />
}
