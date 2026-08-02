import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useRef, type JSX, type ReactNode } from 'react'
import type { Group, Mesh, Texture } from 'three'
import { useWorldStore } from '@renderer/state/worldStore'
import { BACK_WALL_H, LOW_WALL_H, wallHeightFraction, type WallKind } from './layout'

const LERP_RATE = 6

function fullHeightOf(kind: WallKind): number {
  return kind === 'tall' ? BACK_WALL_H : LOW_WALL_H
}

/**
 * A wall authored at full height, animated toward the current wallMode's
 * target fraction by scaling an outer group on the y axis (the mesh itself
 * sits at half its full height inside that group, so it grows from the
 * floor up rather than from its own center).
 */
export function AnimatedWall({
  kind,
  x = 0,
  z = 0,
  width,
  depth,
  color,
  map
}: {
  kind: WallKind
  x?: number
  z?: number
  width: number
  depth: number
  color: string
  map?: Texture
}): JSX.Element {
  const wallMode = useWorldStore((s) => s.wallMode)
  const group = useRef<Group>(null)
  const mesh = useRef<Mesh>(null)
  const scale = useRef(wallHeightFraction(wallMode, kind))
  const fullH = fullHeightOf(kind)

  useFrame((_, dt) => {
    const target = wallHeightFraction(wallMode, kind)
    scale.current += (target - scale.current) * Math.min(dt * LERP_RATE, 1)
    if (group.current) group.current.scale.y = scale.current
    if (mesh.current) mesh.current.castShadow = scale.current >= 0.15
  })

  return (
    <group ref={group} position={[x, 0, z]} scale={[1, scale.current, 1]}>
      <mesh ref={mesh} position={[0, fullH / 2, 0]} receiveShadow>
        <boxGeometry args={[width, fullH, depth]} />
        <meshStandardMaterial color={color} map={map} />
      </mesh>
    </group>
  )
}

/**
 * Wall-mounted decor (bulletin board, whiteboard, window frame): rides the
 * top of its wall as it animates, and hides once the wall is too short to
 * plausibly hold it.
 */
export function WallDecor({
  kind,
  x,
  z,
  mountY,
  halfHeight,
  onClick,
  children
}: {
  kind: WallKind
  x: number
  z: number
  mountY: number
  halfHeight: number
  onClick?: (e: ThreeEvent<MouseEvent>) => void
  children: ReactNode
}): JSX.Element {
  const wallMode = useWorldStore((s) => s.wallMode)
  const group = useRef<Group>(null)
  const scale = useRef(wallHeightFraction(wallMode, kind))
  const fullH = fullHeightOf(kind)

  useFrame((_, dt) => {
    const target = wallHeightFraction(wallMode, kind)
    scale.current += (target - scale.current) * Math.min(dt * LERP_RATE, 1)
    const top = scale.current * fullH
    if (!group.current) return
    group.current.position.y = Math.min(mountY, top - halfHeight)
    group.current.visible = top >= 1.15
  })

  return (
    <group ref={group} position={[x, mountY, z]} onClick={onClick}>
      {children}
    </group>
  )
}
