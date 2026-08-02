import { useMemo, type JSX } from 'react'
import { useWorldStore } from '@renderer/state/worldStore'
import { AgentCharacter } from './AgentCharacter'
import { Room } from './Room'
import { COMMON_W, COMMON_D, WALL_T, MAX_RESIDENTS } from './layout'
import { Prop } from './kenney'
import { Outdoors } from './Outdoors'
import { PhotoWall, Whiteboard } from './props'
import { carpetTexture, woodFloorTexture } from './textures'

const LOW_WALL_H = 0.62

/**
 * The whole home: common room at the origin, one Room per resident agent
 * snapped into its slot. Sides of the common room open up when a room is
 * attached there (the room's own walls carry the boundary).
 */
export function House({ homeId }: { homeId: number }): JSX.Element {
  const agents = useWorldStore((s) => s.agents)
  const home = useWorldStore((s) => s.homes[homeId])
  const setFocusSlot = useWorldStore((s) => s.setFocusSlot)
  const journalCounts = useWorldStore((s) => s.journalCounts)
  const pinCounts = useWorldStore((s) => s.pinCounts)
  const design = home?.design ?? 'home'
  const office = design === 'office'
  const commonFloor = office ? '#aeb6c0' : '#bfa07e'
  const commonWall = office ? '#dfe3e8' : '#e8dcc2'
  const commonFloorTex = useMemo(() => (office ? carpetTexture() : woodFloorTexture()), [office])
  const residents = Object.values(agents)
    .filter((a) => a.homeId === homeId && a.roomSlot >= 0 && a.roomSlot < MAX_RESIDENTS)
    .sort((a, b) => a.roomSlot - b.roomSlot)
  const occupied = new Set(residents.map((a) => a.roomSlot))
  // the common room quietly reflects this household's output
  const totalEntries = residents.reduce((n, a) => n + (journalCounts[a.id] ?? 0), 0)
  const totalPins = residents.reduce((n, a) => n + (pinCounts[a.id] ?? 0), 0)

  const halfW = COMMON_W / 2
  const halfD = COMMON_D / 2

  return (
    <group>
      <Outdoors />

      {/* common room floor */}
      <mesh
        position={[0, -0.04, 0]}
        receiveShadow
        onClick={(e) => {
          e.stopPropagation()
          setFocusSlot(null)
        }}
      >
        <boxGeometry args={[COMMON_W, 0.12, COMMON_D]} />
        <meshStandardMaterial color={commonFloor} map={commonFloorTex} />
      </mesh>

      {/* south wall — always present, waist high */}
      <mesh position={[0, LOW_WALL_H / 2, halfD - WALL_T / 2]} castShadow receiveShadow>
        <boxGeometry args={[COMMON_W, LOW_WALL_H, WALL_T]} />
        <meshStandardMaterial color={commonWall} />
      </mesh>
      {/* north/east/west walls only when no room is attached there */}
      {!occupied.has(0) && (
        <mesh position={[0, LOW_WALL_H / 2, -(halfD - WALL_T / 2)]} castShadow receiveShadow>
          <boxGeometry args={[COMMON_W, LOW_WALL_H, WALL_T]} />
          <meshStandardMaterial color={commonWall} />
        </mesh>
      )}
      {!occupied.has(1) && (
        <mesh position={[halfW - WALL_T / 2, LOW_WALL_H / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[WALL_T, LOW_WALL_H, COMMON_D]} />
          <meshStandardMaterial color={commonWall} />
        </mesh>
      )}
      {!occupied.has(2) && (
        <mesh position={[-(halfW - WALL_T / 2), LOW_WALL_H / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[WALL_T, LOW_WALL_H, COMMON_D]} />
          <meshStandardMaterial color={commonWall} />
        </mesh>
      )}

      {/* common furniture */}
      <Prop name="loungeSofa" position={[0, 0, 2.35]} rotation={[0, Math.PI, 0]} scale={2.6} />
      <Prop name="tableCoffee" position={[0, 0, 0.85]} scale={2.4} />
      {/* freestanding whiteboard on an easel */}
      <group position={[-4.6, 0, -2.2]} rotation={[0, Math.PI / 3.2, 0]}>
        <group position={[0, 1.15, 0]} rotation={[0.06, 0, 0]}>
          <Whiteboard lines={totalEntries} />
        </group>
        {[-0.6, 0.6].map((x, i) => (
          <mesh key={i} position={[x, 0.55, 0]} rotation={[0.06, 0, 0]} castShadow>
            <boxGeometry args={[0.07, 1.35, 0.07]} />
            <meshStandardMaterial color="#84643f" flatShading />
          </mesh>
        ))}
      </group>
      {/* sideboard with photo frames */}
      <group position={[4.2, 0, 2.5]}>
        <mesh position={[0, 0.35, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.9, 0.7, 0.5]} />
          <meshStandardMaterial color="#a9825a" />
        </mesh>
        <group position={[0, 0.95, 0]} rotation={[-0.08, Math.PI, 0]}>
          <PhotoWall frames={Math.floor(totalPins / 2)} />
        </group>
        <Prop name="lampRoundTable" position={[0.75, 0.7, 0]} scale={1.8} />
      </group>
      <Prop name="plantSmall3" position={[-5.2, 0, 3.0]} scale={3} />
      <Prop name="plantSmall2" position={[5.3, 0, -3.1]} scale={3} />
      <Prop name="lampRoundFloor" position={[-5.4, 0, -3.2]} scale={2} />

      {/* soft fill light for the common area */}
      <pointLight position={[0, 2.6, 0.5]} color="#ffe6c4" intensity={5} distance={10} decay={1.7} />

      {residents.map((agent) => (
        <Room key={agent.id} agent={agent} design={design} />
      ))}
      {/* characters live in world space so they can leave their rooms */}
      {residents.map((agent) => (
        <AgentCharacter key={agent.id} agent={agent} />
      ))}
    </group>
  )
}
