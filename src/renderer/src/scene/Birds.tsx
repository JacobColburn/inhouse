import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, type JSX } from 'react'
import { BufferAttribute, BufferGeometry, DoubleSide, Group, Vector3 } from 'three'
import { HAS_FULL_GPU } from '@renderer/gpu'

/**
 * A fixed pool of distant birds, drifting quadratic-bezier arcs across the
 * sky. Purely decorative, ref-driven (no React state, no re-renders):
 * everything lives in a plain array mutated inside useFrame.
 */

const COUNT = HAS_FULL_GPU ? 3 : 1
const MIN_SPAWN_GAP = 20
const MAX_SPAWN_GAP = 60
const MIN_FLIGHT_S = 9
const MAX_FLIGHT_S = 16
const PATH_RADIUS = 22
const WING_COLOR = '#2b2118'

interface BirdState {
  active: boolean
  startTime: number
  duration: number
  nextSpawnAt: number
  p0: Vector3
  p1: Vector3
  p2: Vector3
}

function makeBirdState(seedOffset: number): BirdState {
  return {
    active: false,
    startTime: 0,
    duration: 0,
    // stagger initial spawns instead of all three appearing at once
    nextSpawnAt: seedOffset * 11 + Math.random() * MIN_SPAWN_GAP,
    p0: new Vector3(),
    p1: new Vector3(),
    p2: new Vector3()
  }
}

function spawn(b: BirdState, now: number): void {
  const theta = Math.random() * Math.PI * 2
  const drift = (Math.random() - 0.5) * 0.6
  const y0 = 6 + Math.random() * 4
  const y2 = 6 + Math.random() * 4
  b.p0.set(Math.cos(theta) * PATH_RADIUS, y0, Math.sin(theta) * PATH_RADIUS)
  b.p2.set(
    Math.cos(theta + Math.PI + drift) * PATH_RADIUS,
    y2,
    Math.sin(theta + Math.PI + drift) * PATH_RADIUS
  )
  const mid = new Vector3().addVectors(b.p0, b.p2).multiplyScalar(0.5)
  mid.y += 2 + Math.random() * 2
  b.p1.copy(mid)
  b.startTime = now
  b.duration = MIN_FLIGHT_S + Math.random() * (MAX_FLIGHT_S - MIN_FLIGHT_S)
  b.active = true
}

/** Point on a quadratic bezier at t in [0,1], written into `out`. */
function bezierPoint(p0: Vector3, p1: Vector3, p2: Vector3, t: number, out: Vector3): Vector3 {
  const it = 1 - t
  out.x = it * it * p0.x + 2 * it * t * p1.x + t * t * p2.x
  out.y = it * it * p0.y + 2 * it * t * p1.y + t * t * p2.y
  out.z = it * it * p0.z + 2 * it * t * p1.z + t * t * p2.z
  return out
}

/** Tangent direction of a quadratic bezier at t, written into `out` (not normalized, but non-zero for t in [0,1]). */
function bezierTangent(p0: Vector3, p1: Vector3, p2: Vector3, t: number, out: Vector3): Vector3 {
  const it = 1 - t
  out.x = 2 * it * (p1.x - p0.x) + 2 * t * (p2.x - p1.x)
  out.y = 2 * it * (p1.y - p0.y) + 2 * t * (p2.y - p1.y)
  out.z = 2 * it * (p1.z - p0.z) + 2 * t * (p2.z - p1.z)
  return out
}

function wingGeometry(mirror: 1 | -1): BufferGeometry {
  const geo = new BufferGeometry()
  const s = mirror
  const verts = new Float32Array([0, 0, 0, s * 0.03, 0, -0.14, s * 0.22, 0, -0.03])
  geo.setAttribute('position', new BufferAttribute(verts, 3))
  geo.computeVertexNormals()
  return geo
}

function BirdMesh({ birdRootRef, leftRef, rightRef }: {
  birdRootRef: (g: Group | null) => void
  leftRef: (g: Group | null) => void
  rightRef: (g: Group | null) => void
}): JSX.Element {
  const leftGeo = useMemo(() => wingGeometry(1), [])
  const rightGeo = useMemo(() => wingGeometry(-1), [])

  return (
    <group ref={birdRootRef} visible={false}>
      <group ref={leftRef}>
        <mesh geometry={leftGeo}>
          <meshBasicMaterial color={WING_COLOR} side={DoubleSide} />
        </mesh>
      </group>
      <group ref={rightRef}>
        <mesh geometry={rightGeo}>
          <meshBasicMaterial color={WING_COLOR} side={DoubleSide} />
        </mesh>
      </group>
    </group>
  )
}

export function Birds(): JSX.Element {
  const states = useRef<BirdState[]>(
    Array.from({ length: COUNT }, (_, i) => makeBirdState(i))
  )
  const roots = useRef<(Group | null)[]>(Array.from({ length: COUNT }, () => null))
  const lefts = useRef<(Group | null)[]>(Array.from({ length: COUNT }, () => null))
  const rights = useRef<(Group | null)[]>(Array.from({ length: COUNT }, () => null))
  const tmpPos = useMemo(() => new Vector3(), [])
  const tmpTangent = useMemo(() => new Vector3(), [])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    for (let i = 0; i < COUNT; i++) {
      const b = states.current[i]
      const root = roots.current[i]
      if (!root) continue

      if (!b.active) {
        if (t < b.nextSpawnAt) {
          root.visible = false
          continue
        }
        spawn(b, t)
      }

      const u = (t - b.startTime) / b.duration
      if (u >= 1) {
        b.active = false
        b.nextSpawnAt = t + MIN_SPAWN_GAP + Math.random() * (MAX_SPAWN_GAP - MIN_SPAWN_GAP)
        root.visible = false
        continue
      }

      root.visible = true
      bezierPoint(b.p0, b.p1, b.p2, u, tmpPos)
      root.position.copy(tmpPos)
      bezierTangent(b.p0, b.p1, b.p2, u, tmpTangent)
      root.rotation.y = Math.atan2(tmpTangent.x, tmpTangent.z)

      const flap = Math.sin(t * 9) * 0.6
      const left = lefts.current[i]
      const right = rights.current[i]
      if (left) left.rotation.z = flap
      if (right) right.rotation.z = -flap
    }
  })

  return (
    <group>
      {Array.from({ length: COUNT }, (_, i) => (
        <BirdMesh
          key={i}
          birdRootRef={(g) => (roots.current[i] = g)}
          leftRef={(g) => (lefts.current[i] = g)}
          rightRef={(g) => (rights.current[i] = g)}
        />
      ))}
    </group>
  )
}
