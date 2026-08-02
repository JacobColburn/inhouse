import { RoundedBox } from '@react-three/drei'
import type { JSX } from 'react'

/**
 * The few props that stay hand-built: wall decor with data-driven content
 * (pins, whiteboard lines, photos) and the clickable journal. Furniture is
 * Kenney Furniture Kit GLBs — see kenney.tsx.
 */

const WOOD_DARK = '#84643f'
const METAL = '#6d7a8a'
const PAPER = '#f2ead8'
const CORK = '#c9a06c'

const ACCENT_COLORS = ['#c96f6f', '#6fa8c9', '#87b37a', '#d9b45f', '#9c7fc9', '#d98a5f']
const PIN_COLORS = ['#e5e0d0', '#f0d9a8', '#d8e5d0', '#e8d0d0']

function Mat({
  color,
  emissive,
  emissiveIntensity
}: {
  color: string
  emissive?: string
  emissiveIntensity?: number
}): JSX.Element {
  return (
    <meshStandardMaterial
      color={color}
      emissive={emissive ?? '#000000'}
      emissiveIntensity={emissiveIntensity ?? 0}
      flatShading
    />
  )
}

/** The clickable journal — glows warmly when an unread entry exists. */
export function JournalBook({ glow = false }: { glow?: boolean }): JSX.Element {
  return (
    <mesh rotation={[0, -0.35, 0]} castShadow>
      <boxGeometry args={[0.26, 0.05, 0.34]} />
      <Mat
        color="#8a4f3d"
        emissive={glow ? '#ffb347' : '#000000'}
        emissiveIntensity={glow ? 0.6 : 0}
      />
    </mesh>
  )
}

export function BulletinBoard({ pinCount = 0 }: { pinCount?: number }): JSX.Element {
  const shown = Math.min(pinCount, 8)
  return (
    <group>
      <RoundedBox args={[1.15, 0.85, 0.05]} radius={0.025} smoothness={2} castShadow>
        <Mat color={WOOD_DARK} />
      </RoundedBox>
      <mesh position={[0, 0, 0.012]}>
        <boxGeometry args={[1.03, 0.73, 0.04]} />
        <Mat color={CORK} />
      </mesh>
      {Array.from({ length: shown }).map((_, i) => {
        const col = i % 4
        const row = Math.floor(i / 4)
        return (
          <group
            key={i}
            position={[-0.38 + col * 0.25, 0.17 - row * 0.36, 0.045]}
            rotation={[0, 0, (((i * 13) % 7) - 3) * 0.045]}
          >
            <mesh>
              <planeGeometry args={[0.18, 0.22]} />
              <Mat color={PIN_COLORS[i % PIN_COLORS.length]} />
            </mesh>
            <mesh position={[0, 0.1, 0.012]}>
              <sphereGeometry args={[0.016, 6, 6]} />
              <Mat color="#c94f4f" />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}

/** Window pane hung on a wall; renders a warm "outside" glow. */
export function WindowFrame(): JSX.Element {
  return (
    <group>
      <RoundedBox args={[0.8, 0.9, 0.08]} radius={0.02} smoothness={2} castShadow>
        <Mat color={PAPER} />
      </RoundedBox>
      <mesh position={[0, 0, 0.03]}>
        <planeGeometry args={[0.64, 0.74]} />
        <meshStandardMaterial color="#ffd9a0" emissive="#ffe7bd" emissiveIntensity={0.65} />
      </mesh>
      <mesh position={[0, 0, 0.045]}>
        <boxGeometry args={[0.05, 0.78, 0.02]} />
        <Mat color={PAPER} />
      </mesh>
      <mesh position={[0, 0, 0.045]}>
        <boxGeometry args={[0.68, 0.05, 0.02]} />
        <Mat color={PAPER} />
      </mesh>
    </group>
  )
}

export function Whiteboard({ lines = 0 }: { lines?: number }): JSX.Element {
  const shown = Math.min(lines, 5)
  return (
    <group>
      <RoundedBox args={[1.7, 1.05, 0.06]} radius={0.03} smoothness={2} castShadow>
        <Mat color={METAL} />
      </RoundedBox>
      <mesh position={[0, 0, 0.035]}>
        <planeGeometry args={[1.56, 0.9]} />
        <Mat color="#f7f5ee" />
      </mesh>
      {Array.from({ length: shown }).map((_, i) => (
        <mesh key={i} position={[-0.15 + (i % 2) * 0.06, 0.3 - i * 0.15, 0.045]}>
          <planeGeometry args={[1.0 - (i % 3) * 0.18, 0.035]} />
          <Mat color={['#4f79c9', '#c94f4f', '#3f8f4f'][i % 3]} />
        </mesh>
      ))}
    </group>
  )
}

/** The universal office signifier. Bubbles not included. */
export function WaterCooler(): JSX.Element {
  return (
    <group>
      <RoundedBox args={[0.34, 1.0, 0.34]} radius={0.02} smoothness={2} position={[0, 0.5, 0]} castShadow>
        <Mat color="#dfe3e8" />
      </RoundedBox>
      <mesh position={[0, 1.22, 0]} castShadow>
        <cylinderGeometry args={[0.13, 0.15, 0.42, 16]} />
        <meshStandardMaterial
          color="#9fd3e8"
          transparent
          opacity={0.75}
          emissive="#bfe6f5"
          emissiveIntensity={0.15}
        />
      </mesh>
      <mesh position={[0.12, 0.78, 0.18]} castShadow>
        <boxGeometry args={[0.05, 0.06, 0.05]} />
        <Mat color="#4f79c9" />
      </mesh>
    </group>
  )
}

export function PhotoWall({ frames = 0 }: { frames?: number }): JSX.Element {
  const shown = Math.min(frames, 6)
  return (
    <group>
      {Array.from({ length: shown }).map((_, i) => {
        const col = i % 3
        const row = Math.floor(i / 3)
        return (
          <group key={i} position={[-0.5 + col * 0.5, 0.25 - row * 0.55, 0]}>
            <mesh castShadow>
              <boxGeometry args={[0.36, 0.42, 0.04]} />
              <Mat color={WOOD_DARK} />
            </mesh>
            <mesh position={[0, 0, 0.022]}>
              <planeGeometry args={[0.28, 0.34]} />
              <Mat color={ACCENT_COLORS[i % ACCENT_COLORS.length]} />
            </mesh>
          </group>
        )
      })}
    </group>
  )
}
