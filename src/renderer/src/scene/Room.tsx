import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, type JSX } from 'react'
import type { PointLight } from 'three'
import { Color } from 'three'
import type { AgentView, HomeDesign } from '@shared/models'
import { defaultTraces } from '@shared/models'
import { useWorldStore } from '@renderer/state/worldStore'
import { ROOM_SLOTS, ROOM_SIZE, WALL_T, DOOR_W } from './layout'
import { Prop } from './kenney'
import { Keepsakes } from './Keepsakes'
import { LiveScreen } from './LiveScreen'
import { BulletinBoard, JournalBook, WaterCooler, Whiteboard, WindowFrame } from './props'
import { carpetTexture, plasterTexture, woodFloorTexture } from './textures'
import { AnimatedWall, WallDecor } from './walls'
import { Mess } from './Mess'

const HALF = ROOM_SIZE / 2
const DOOR_SEG = (ROOM_SIZE - DOOR_W) / 2

const PLANTS = ['plantSmall1', 'plantSmall2', 'plantSmall3']
const RUGS = ['rugRounded', 'rugRound', 'rugRectangle']
const LAMPS = ['lampRoundFloor', 'lampSquareFloor']

function paleTint(hex: string, base: string): string {
  const c = new Color(hex)
  c.lerp(new Color(base), 0.62)
  return `#${c.getHexString()}`
}

/** Interior palettes per home design: warm wood vs cool office carpet. */
const DESIGN_PALETTE: Record<HomeDesign, { wallBase: string; floor: string }> = {
  home: { wallBase: '#f6ead2', floor: '#c9a276' },
  office: { wallBase: '#e2e6ea', floor: '#9aa4b0' }
}

function hashOf(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h
}

/**
 * One agent's room: floor, dollhouse walls, Kenney furniture, wall decor,
 * and the resident character. Laid out in room-local space; the whole group
 * rotates into its slot.
 */
export function Room({
  agent,
  design = 'home'
}: {
  agent: AgentView
  design?: HomeDesign
}): JSX.Element {
  const slot = ROOM_SLOTS[agent.roomSlot]
  const light = useRef<PointLight>(null)
  const traces =
    useWorldStore((s) => s.traces[agent.id]) ?? defaultTraces(agent.id)
  const setFocusSlot = useWorldStore((s) => s.setFocusSlot)
  const setOverlay = useWorldStore((s) => s.setOverlay)
  const pinCount = useWorldStore((s) => s.pinCounts[agent.id] ?? 0)
  const journalGlow = useWorldStore((s) => s.journalGlow[agent.id] ?? false)
  const office = design === 'office'
  const palette = DESIGN_PALETTE[design]
  const wallColor = paleTint(agent.color, palette.wallBase)
  const active = agent.activeSessions > 0
  const h = hashOf(agent.id)
  const rug = office ? 'rugRectangle' : RUGS[h % RUGS.length]
  // >>> keeps the shift unsigned — h >> 3 goes negative for large hashes
  const lamp = office ? 'lampSquareFloor' : LAMPS[(h >>> 3) % LAMPS.length]
  const floorTex = useMemo(() => (office ? carpetTexture() : woodFloorTexture()), [office])
  const wallTex = useMemo(plasterTexture, [])

  useFrame((_, dt) => {
    if (!light.current) return
    const target = active ? 15 : 3
    light.current.intensity += (target - light.current.intensity) * Math.min(dt * 2.5, 1)
  })

  return (
    <group position={slot.position} rotation={[0, slot.rotationY, 0]}>
      {/* floor */}
      <mesh
        position={[0, -0.05, 0]}
        receiveShadow
        onClick={(e) => {
          e.stopPropagation()
          setFocusSlot(agent.roomSlot)
        }}
      >
        <boxGeometry args={[ROOM_SIZE, 0.1, ROOM_SIZE]} />
        <meshStandardMaterial color={palette.floor} map={floorTex} />
      </mesh>

      {/* back wall (north): tall, holds window + board */}
      <AnimatedWall
        kind="tall"
        x={0}
        z={-HALF + WALL_T / 2}
        width={ROOM_SIZE}
        depth={WALL_T}
        color={wallColor}
        map={wallTex}
      />
      {/* side walls: waist high */}
      {[HALF - WALL_T / 2, -(HALF - WALL_T / 2)].map((x, i) => (
        <AnimatedWall
          key={i}
          kind="low"
          x={x}
          z={0}
          width={WALL_T}
          depth={ROOM_SIZE}
          color={wallColor}
        />
      ))}
      {/* door wall (south): waist high with a gap */}
      {[-(DOOR_W / 2 + DOOR_SEG / 2), DOOR_W / 2 + DOOR_SEG / 2].map((x, i) => (
        <AnimatedWall
          key={i}
          kind="low"
          x={x}
          z={HALF - WALL_T / 2}
          width={DOOR_SEG}
          depth={WALL_T}
          color={wallColor}
        />
      ))}

      {/* --- desk corner (north): desk, screen, keyboard, chair ---
          Kenney kit is ~half real-world scale; clusters are scaled x2 with
          children positioned in the kit's native units. */}
      <group position={[0.9, 0, -2.45]} scale={2}>
        <Prop name="desk" />
        <Prop name="computerScreen" position={[0, 0.385, -0.06]} />
        {/* the monitor is ON: live feed of this agent's real work */}
        <LiveScreen
          agentId={agent.id}
          width={0.3}
          height={0.19}
          position={[0, 0.545, 0.0]}
        />
        <Prop name="computerKeyboard" position={[0, 0.385, 0.08]} />
        {traces.clutterTier >= 2 && (
          <Prop name="laptop" position={[-0.26, 0.385, 0.04]} rotation={[0, 0.5, 0]} />
        )}
      </group>
      {traces.clutterTier >= 1 && (
        <mesh position={[1.62, 0.83, -2.35]} castShadow>
          <cylinderGeometry args={[0.05, 0.045, 0.1, 12]} />
          <meshStandardMaterial color="#c96f6f" flatShading />
        </mesh>
      )}
      <Prop name="chairDesk" position={[0.9, 0, -1.7]} rotation={[0, Math.PI, 0]} scale={2} />
      <Mess agentId={agent.id} />

      {/* wall decor: cork board at home, whiteboard at the office */}
      <WallDecor
        kind="tall"
        x={-1.2}
        z={-2.86}
        mountY={1.35}
        halfHeight={0.53}
        onClick={(e) => {
          e.stopPropagation()
          setOverlay({ type: 'board', agentId: agent.id })
        }}
      >
        {office ? <Whiteboard lines={Math.min(pinCount, 5)} /> : <BulletinBoard pinCount={pinCount} />}
      </WallDecor>
      <WallDecor kind="tall" x={2.1} z={-2.88} mountY={1.45} halfHeight={0.45}>
        <WindowFrame />
      </WallDecor>

      {/* bookcase (west wall) — piles of books appear as files are read */}
      <group position={[-2.65, 0, -0.9]} rotation={[0, Math.PI / 2, 0]} scale={2}>
        <Prop name="bookcaseOpen" />
        {Array.from({ length: Math.min(traces.booksTier * 2, 6) }).map((_, i) => (
          <Prop
            key={i}
            name="books"
            position={[-0.09 + (i % 2) * 0.18, 0.03 + Math.floor(i / 2) * 0.28, 0.02]}
            rotation={[0, ((i * 53) % 7) * 0.08, 0]}
            scale={0.8}
          />
        ))}
      </group>

      {/* south-west corner: amber CRT at home, water cooler at the office */}
      {office ? (
        <group position={[-2.5, 0, 1.75]} rotation={[0, Math.PI / 2, 0]}>
          <WaterCooler />
        </group>
      ) : (
        <group position={[-2.55, 0, 1.75]} rotation={[0, Math.PI / 2, 0]} scale={2}>
          <Prop name="tableCoffee" />
          <Prop name="televisionVintage" position={[0, 0.23, 0]} />
          <LiveScreen
            agentId={agent.id}
            variant="crt"
            width={0.26}
            height={0.17}
            position={[0, 0.37, 0.137]}
          />
        </group>
      )}

      {/* east wall: bed at home, nap couch at the office (same sleep spot) */}
      {office ? (
        <Prop
          name="loungeSofa"
          position={[2.45, 0, 1.35]}
          rotation={[0, -Math.PI / 2, 0]}
          scale={2}
          tint={{ node: '*', color: agent.color, amount: 0.25 }}
        />
      ) : (
        <group position={[2.35, 0, 1.35]} scale={2}>
          <Prop name="bedSingle" tint={{ node: 'cover', color: agent.color, amount: 0.7 }} />
          <Prop name="pillow" position={[0, 0.31, -0.44]} />
        </group>
      )}
      <group
        position={[2.6, 0, -0.2]}
        onClick={(e) => {
          e.stopPropagation()
          setOverlay({ type: 'journal', agentId: agent.id })
        }}
      >
        {office ? (
          <Prop name="tableCoffee" scale={1.7} />
        ) : (
          <Prop name="cabinetBedDrawerTable" scale={2} />
        )}
        <group position={[0, office ? 0.42 : 0.55, 0]}>
          <JournalBook glow={journalGlow} />
        </group>
        {!office && traces.clutterTier >= 3 && (
          <Prop name="radio" position={[0, 0.55, -0.14]} scale={1.4} />
        )}
      </group>

      {/* plant grows with days active */}
      {traces.plantTier > 0 && (
        <Prop name={PLANTS[Math.min(traces.plantTier, 3) - 1]} position={[2.62, 0, -2.5]} scale={2.5} />
      )}
      <Prop name={lamp} position={[-2.55, 0, -2.5]} scale={2} />

      {/* rug, tinted toward the agent's color */}
      <Prop
        name={rug}
        position={[0.2, 0.005, 0.3]}
        scale={2}
        tint={{ node: '*', color: agent.color, amount: 0.3 }}
      />

      {/* keepsakes: the room remembers */}
      <Keepsakes agentId={agent.id} />

      {/* warm "someone's home" light */}
      <pointLight
        ref={light}
        position={[0, 2.1, -0.4]}
        color="#ffc98f"
        intensity={3}
        distance={7.5}
        decay={1.6}
      />
    </group>
  )
}
