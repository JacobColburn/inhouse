import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import { useRef, type JSX } from 'react'
import { DoubleSide, type Group } from 'three'
import { useWorldStore } from '@renderer/state/worldStore'
import type { MessItem } from '@renderer/behavior/mess'

/**
 * Ephemeral desk mess, rendered near the desk cluster: soda cans from
 * hacking sessions, and crumpled paper thrown at (or past) the bin while
 * typing. Purely cosmetic — mess.ts decides what spawns, this just draws it.
 */

const BIN_POS: [number, number, number] = [1.9, 0, -1.9]
const DESK_THROW_ORIGIN: [number, number, number] = [0.9, 0.9, -2.15]
const FLIGHT_MS = 500

function TrashBin(): JSX.Element {
  return (
    <group position={BIN_POS}>
      <mesh position={[0, 0.17, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[0.15, 0.12, 0.34, 14, 1, true]} />
        <meshStandardMaterial color="#8a95a3" side={DoubleSide} flatShading />
      </mesh>
      <mesh position={[0, 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[0.12, 14]} />
        <meshStandardMaterial color="#6d7a8a" flatShading />
      </mesh>
      <RoundedBox
        args={[0.34, 0.025, 0.34]}
        radius={0.012}
        smoothness={2}
        position={[0, 0.345, 0]}
        castShadow
      >
        <meshStandardMaterial color="#6d7a8a" flatShading />
      </RoundedBox>
    </group>
  )
}

function Can(): JSX.Element {
  return (
    <group>
      <mesh castShadow>
        <cylinderGeometry args={[0.045, 0.045, 0.11, 12]} />
        <meshStandardMaterial color="#c9463f" metalness={0.4} roughness={0.4} flatShading />
      </mesh>
      <mesh position={[0.015, 0.058, 0]} rotation={[0, 0, 0.3]} castShadow>
        <boxGeometry args={[0.03, 0.008, 0.02]} />
        <meshStandardMaterial color="#d8d8d8" metalness={0.6} roughness={0.3} />
      </mesh>
    </group>
  )
}

function CrumpledPaper({ jitter }: { jitter: { x: number; z: number } }): JSX.Element {
  return (
    <mesh
      castShadow
      scale={[0.6 + jitter.x, 0.6, 0.6 + jitter.z]}
      rotation={[jitter.x * 4, jitter.z * 3, jitter.x * 2]}
    >
      <icosahedronGeometry args={[0.07, 0]} />
      <meshStandardMaterial color="#f2ead8" flatShading />
    </mesh>
  )
}

/** A single spawned item: paper items fly a short parabolic arc from the desk to their resting spot. */
function MessPiece({ item }: { item: MessItem }): JSX.Element {
  const ref = useRef<Group>(null)
  const rest: [number, number, number] =
    item.kind === 'can'
      ? [DESK_THROW_ORIGIN[0] + item.jitter.x, 0, DESK_THROW_ORIGIN[2] + 0.3 + item.jitter.z]
      : item.kind === 'paperBin'
        ? [BIN_POS[0] + item.jitter.x * 0.3, 0.36, BIN_POS[2] + item.jitter.z * 0.3]
        : [BIN_POS[0] + item.jitter.x * 2.2, 0, BIN_POS[2] + item.jitter.z * 2.2]

  useFrame(() => {
    const g = ref.current
    if (!g) return
    if (item.kind === 'can') {
      g.position.set(...rest)
      return
    }
    const t = Math.min((performance.now() - item.spawnedAt) / FLIGHT_MS, 1)
    const x = DESK_THROW_ORIGIN[0] + (rest[0] - DESK_THROW_ORIGIN[0]) * t
    const z = DESK_THROW_ORIGIN[2] + (rest[2] - DESK_THROW_ORIGIN[2]) * t
    const y = DESK_THROW_ORIGIN[1] + (rest[1] - DESK_THROW_ORIGIN[1]) * t + Math.sin(t * Math.PI) * 0.5
    g.position.set(x, y, z)
  })

  return (
    <group ref={ref} position={item.kind === 'can' ? rest : DESK_THROW_ORIGIN}>
      {item.kind === 'can' ? <Can /> : <CrumpledPaper jitter={item.jitter} />}
    </group>
  )
}

export function Mess({ agentId }: { agentId: string }): JSX.Element {
  const items = useWorldStore((s) => s.mess[agentId]) ?? []

  return (
    <group>
      <TrashBin />
      {items.map((item) => (
        <MessPiece key={item.id} item={item} />
      ))}
    </group>
  )
}
