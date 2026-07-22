import { useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { useEffect, useRef, type JSX } from 'react'
import { Vector3 } from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { useWorldStore } from '@renderer/state/worldStore'
import { ROOM_SLOTS } from './layout'

const OVERVIEW_POS = new Vector3(0, 13.5, 15.5)
const OVERVIEW_TARGET = new Vector3(0, 0.4, -0.6)
const TWEEN_MS = 1100

/**
 * Constrained dollhouse orbit + click-a-room-to-focus. Focusing tweens the
 * camera to frame that room from its open (door) side, then hands control
 * back to the user for free orbiting.
 */
export function CameraRig(): JSX.Element {
  const controls = useRef<OrbitControlsImpl>(null)
  const camera = useThree((s) => s.camera)
  const focusSlot = useWorldStore((s) => s.focusSlot)

  const tween = useRef<{
    fromPos: Vector3
    fromTarget: Vector3
    toPos: Vector3
    toTarget: Vector3
    start: number
  } | null>(null)

  useEffect(() => {
    const c = controls.current
    if (!c) return
    let toPos: Vector3
    let toTarget: Vector3
    if (focusSlot === null) {
      toPos = OVERVIEW_POS.clone()
      toTarget = OVERVIEW_TARGET.clone()
    } else {
      const slot = ROOM_SLOTS[focusSlot]
      const room = new Vector3(...slot.position)
      // approach from the door side (toward the house center)
      const dir = room.clone().multiplyScalar(-1).setY(0).normalize()
      toPos = room.clone().addScaledVector(dir, 6.2).add(new Vector3(0, 5.4, 0))
      toTarget = room.clone().add(new Vector3(0, 0.7, 0))
    }
    tween.current = {
      fromPos: camera.position.clone(),
      fromTarget: c.target.clone(),
      toPos,
      toTarget,
      start: performance.now()
    }
  }, [focusSlot, camera])

  useFrame(() => {
    const c = controls.current
    const tw = tween.current
    if (!c || !tw) return
    const t = Math.min((performance.now() - tw.start) / TWEEN_MS, 1)
    const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2 // easeInOutQuad
    camera.position.lerpVectors(tw.fromPos, tw.toPos, e)
    c.target.lerpVectors(tw.fromTarget, tw.toTarget, e)
    c.update()
    if (t >= 1) tween.current = null
  })

  return (
    <OrbitControls
      ref={controls}
      target={OVERVIEW_TARGET.toArray()}
      enableDamping
      dampingFactor={0.08}
      minDistance={5}
      maxDistance={34}
      minPolarAngle={Math.PI * 0.14}
      maxPolarAngle={Math.PI * 0.42}
      onStart={() => {
        tween.current = null // user grabbed the camera: cancel any tween
      }}
    />
  )
}
