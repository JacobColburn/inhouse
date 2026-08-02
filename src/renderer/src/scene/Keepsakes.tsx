import { useState, type JSX } from 'react'
import { Html } from '@react-three/drei'
import type { Keepsake } from '@shared/keepsakes'
import { isGiftKind } from '@shared/keepsakes'
import { useWorldStore } from '@renderer/state/worldStore'
import { Prop } from './kenney'

/**
 * Earned keepsakes sit on a picture rail along the room's back wall;
 * gifts stand on the floor near the rug. Click one to read its story.
 * Quiet by design — objects, not popups.
 */

function Gold({ children }: { children?: never }): JSX.Element {
  void children
  return <meshStandardMaterial color="#d9a94f" metalness={0.55} roughness={0.35} />
}

function KeepsakeMesh({ kind }: { kind: string }): JSX.Element {
  switch (kind) {
    case 'first-words':
      // tiny framed page
      return (
        <group>
          <mesh castShadow>
            <boxGeometry args={[0.26, 0.32, 0.03]} />
            <meshStandardMaterial color="#84643f" flatShading />
          </mesh>
          <mesh position={[0, 0, 0.017]}>
            <planeGeometry args={[0.2, 0.26]} />
            <meshStandardMaterial color="#f2ead8" />
          </mesh>
        </group>
      )
    case 'bookworm':
      return (
        <mesh castShadow rotation={[0, 0.3, 0]}>
          <boxGeometry args={[0.2, 0.26, 0.07]} />
          <Gold />
        </mesh>
      )
    case 'builder':
      // little trophy
      return (
        <group>
          <mesh position={[0, 0.03, 0]} castShadow>
            <cylinderGeometry args={[0.09, 0.11, 0.06, 10]} />
            <Gold />
          </mesh>
          <mesh position={[0, 0.16, 0]} castShadow>
            <cylinderGeometry args={[0.03, 0.05, 0.2, 10]} />
            <Gold />
          </mesh>
          <mesh position={[0, 0.3, 0]} castShadow>
            <sphereGeometry args={[0.09, 10, 8]} />
            <Gold />
          </mesh>
        </group>
      )
    case 'survivor':
      // medal on a ribbon
      return (
        <group>
          <mesh position={[0, 0.1, 0]} castShadow>
            <boxGeometry args={[0.08, 0.2, 0.02]} />
            <meshStandardMaterial color="#c94f4f" flatShading />
          </mesh>
          <mesh position={[0, -0.04, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <cylinderGeometry args={[0.09, 0.09, 0.02, 12]} />
            <Gold />
          </mesh>
        </group>
      )
    case 'marathoner':
      // the lucky mug
      return (
        <group>
          <mesh castShadow>
            <cylinderGeometry args={[0.08, 0.07, 0.16, 10]} />
            <Gold />
          </mesh>
          <mesh position={[0.09, 0, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
            <torusGeometry args={[0.045, 0.014, 6, 10]} />
            <Gold />
          </mesh>
        </group>
      )
    default:
      return (
        <mesh castShadow>
          <icosahedronGeometry args={[0.1, 0]} />
          <Gold />
        </mesh>
      )
  }
}

function GiftMesh({ item }: { item: string }): JSX.Element {
  switch (item) {
    case 'radio':
      return <Prop name="radio" scale={1.6} />
    case 'lamp':
      return <Prop name="lampRoundTable" scale={1.8} />
    case 'plant':
      return <Prop name="plantSmall2" scale={2.4} />
    case 'books':
      return <Prop name="books" scale={1.8} />
    case 'laptop':
      return <Prop name="laptop" scale={1.7} />
    default:
      return (
        <mesh castShadow position={[0, 0.12, 0]}>
          <boxGeometry args={[0.24, 0.24, 0.24]} />
          <meshStandardMaterial color="#c96f6f" flatShading />
        </mesh>
      )
  }
}

/** Rendered inside a room group (room-local coordinates). */
export function Keepsakes({ agentId }: { agentId: string }): JSX.Element {
  const keepsakes = useWorldStore((s) => s.keepsakes[agentId]) ?? []
  const [openNote, setOpenNote] = useState<string | null>(null)

  const earned = keepsakes.filter((k) => !isGiftKind(k.kind))
  const gifts = keepsakes.filter((k) => isGiftKind(k.kind))

  return (
    <group>
      {/* picture rail along the back wall */}
      {earned.length > 0 && (
        <mesh position={[-0.4, 1.86, -2.82]} castShadow>
          <boxGeometry args={[3.4, 0.05, 0.18]} />
          <meshStandardMaterial color="#84643f" flatShading />
        </mesh>
      )}
      {earned.map((k, i) => (
        <group
          key={k.id}
          position={[-1.8 + i * 0.7, 1.98, -2.82]}
          onClick={(e) => {
            e.stopPropagation()
            setOpenNote(openNote === k.id ? null : k.id)
          }}
        >
          <KeepsakeMesh kind={k.kind} />
          {openNote === k.id && (
            <Html position={[0, 0.35, 0]} center distanceFactor={7} zIndexRange={[10, 0]}>
              <div
                style={{
                  background: 'rgba(20, 16, 32, 0.92)',
                  color: '#f2ead8',
                  padding: '6px 12px',
                  borderRadius: 10,
                  fontSize: 12.5,
                  fontFamily: 'Georgia, serif',
                  width: 190,
                  textAlign: 'center',
                  border: '1px solid rgba(255,255,255,0.16)'
                }}
              >
                {k.note}
              </div>
            </Html>
          )}
        </group>
      ))}

      {/* gifts stand on the floor along the south wall */}
      {gifts.map((k, i) => (
        <group
          key={k.id}
          position={[-1.6 + i * 0.75, 0, 2.35]}
          rotation={[0, -0.3 + (i % 3) * 0.3, 0]}
          onClick={(e) => {
            e.stopPropagation()
            setOpenNote(openNote === k.id ? null : k.id)
          }}
        >
          <GiftMesh item={k.kind.slice('gift:'.length)} />
          {openNote === k.id && (
            <Html position={[0, 0.7, 0]} center distanceFactor={7} zIndexRange={[10, 0]}>
              <div
                style={{
                  background: 'rgba(20, 16, 32, 0.92)',
                  color: '#f2ead8',
                  padding: '6px 12px',
                  borderRadius: 10,
                  fontSize: 12.5,
                  fontFamily: 'Georgia, serif',
                  width: 190,
                  textAlign: 'center',
                  border: '1px solid rgba(255,255,255,0.16)'
                }}
              >
                {k.note}
              </div>
            </Html>
          )}
        </group>
      ))}
    </group>
  )
}
