import { useMemo, type JSX } from 'react'
import { OrbitControls, Html } from '@react-three/drei'
import { Color } from 'three'
import type { Home } from '@shared/models'
import { useWorldStore } from '@renderer/state/worldStore'
import { grassTexture } from './Outdoors'
import { Birds } from './Birds'

/**
 * The street: a cul-de-sac with every home arranged around the court.
 * This is the app's landing view — pick a home to step inside.
 */

const HOME_TINTS = ['#e6d3b3', '#d9c4e0', '#c4d8e0', '#e0cdc4', '#cfe0c4', '#e0dfc4']
const ROOF_TINTS = ['#a06a56', '#7a5a78', '#5a6f7a', '#8a6a58', '#6a7a58', '#8a8158']

function HomeExterior({
  home,
  position,
  rotationY,
  lively
}: {
  home: Home
  position: [number, number, number]
  rotationY: number
  lively: boolean
}): JSX.Element {
  const setView = useWorldStore((s) => s.setView)
  const body = HOME_TINTS[home.id % HOME_TINTS.length]
  const roof = ROOF_TINTS[home.id % ROOF_TINTS.length]
  const trim = useMemo(() => {
    const c = new Color(body)
    c.lerp(new Color('#5c4a38'), 0.45)
    return `#${c.getHexString()}`
  }, [body])

  return (
    <group
      position={position}
      rotation={[0, rotationY, 0]}
      onClick={(e) => {
        e.stopPropagation()
        setView({ type: 'home', homeId: home.id })
      }}
      onPointerOver={() => (document.body.style.cursor = 'pointer')}
      onPointerOut={() => (document.body.style.cursor = 'default')}
    >
      {home.design === 'office' ? (
        <>
          {/* office: flat-roofed commercial block with a window strip */}
          <mesh position={[0, 1.55, 0]} castShadow receiveShadow>
            <boxGeometry args={[4.8, 3.1, 3.4]} />
            <meshStandardMaterial color={body} flatShading />
          </mesh>
          <mesh position={[0, 3.22, 0]} castShadow>
            <boxGeometry args={[5.1, 0.24, 3.7]} />
            <meshStandardMaterial color={roof} flatShading />
          </mesh>
          <mesh position={[0, 2.05, 1.72]}>
            <planeGeometry args={[4.0, 0.8]} />
            <meshStandardMaterial
              color={lively ? '#dff2ff' : '#3a3f52'}
              emissive={lively ? '#bfe6f5' : '#000000'}
              emissiveIntensity={lively ? 1.1 : 0}
            />
          </mesh>
          {/* glass double door */}
          <mesh position={[0, 0.9, 1.72]} castShadow>
            <boxGeometry args={[1.3, 1.8, 0.08]} />
            <meshStandardMaterial color={trim} flatShading />
          </mesh>
        </>
      ) : (
        <>
          {/* house: pitched roof, chimney, cottage windows */}
          <mesh position={[0, 1.3, 0]} castShadow receiveShadow>
            <boxGeometry args={[4.4, 2.6, 3.4]} />
            <meshStandardMaterial color={body} flatShading />
          </mesh>
          <mesh position={[0, 3.3, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
            <coneGeometry args={[3.4, 1.8, 4]} />
            <meshStandardMaterial color={roof} flatShading />
          </mesh>
          <mesh position={[1.2, 4.0, -0.6]} castShadow>
            <boxGeometry args={[0.45, 1.0, 0.45]} />
            <meshStandardMaterial color={trim} flatShading />
          </mesh>
          <mesh position={[0, 0.85, 1.72]} castShadow>
            <boxGeometry args={[0.85, 1.7, 0.08]} />
            <meshStandardMaterial color={trim} flatShading />
          </mesh>
          {[-1.35, 1.35].map((x, i) => (
            <mesh key={i} position={[x, 1.5, 1.72]}>
              <planeGeometry args={[0.75, 0.75]} />
              <meshStandardMaterial
                color={lively ? '#ffdf9e' : '#3a3f52'}
                emissive={lively ? '#ffc86e' : '#000000'}
                emissiveIntensity={lively ? 1.3 : 0}
              />
            </mesh>
          ))}
        </>
      )}
      {/* porch step + name sign */}
      <mesh position={[0, 0.08, 2.05]} receiveShadow castShadow>
        <boxGeometry args={[1.3, 0.16, 0.7]} />
        <meshStandardMaterial color="#c2b49a" flatShading />
      </mesh>
      <Html position={[0, 2.9, 1.9]} center distanceFactor={16} zIndexRange={[5, 0]}>
        <div
          style={{
            background: 'rgba(20, 16, 32, 0.82)',
            color: '#f2ead8',
            padding: '4px 12px',
            borderRadius: 10,
            fontSize: 14,
            fontFamily: 'Georgia, serif',
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
            border: '1px solid rgba(255,255,255,0.16)'
          }}
        >
          {home.name}
        </div>
      </Html>
    </group>
  )
}

export function StreetScene(): JSX.Element {
  const homes = useWorldStore((s) => s.homes)
  const agents = useWorldStore((s) => s.agents)
  const grass = useMemo(grassTexture, [])

  const list = Object.values(homes).sort((a, b) => a.streetSlot - b.streetSlot)
  const n = Math.max(list.length, 1)
  const RADIUS = 14

  return (
    <group>
      {/* lawn to the horizon */}
      <mesh position={[0, -0.12, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[240, 240]} />
        <meshStandardMaterial map={grass} color="#c9d6b8" />
      </mesh>

      {/* the court + sidewalk ring */}
      <mesh position={[0, -0.05, 4]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[8.5, 40]} />
        <meshStandardMaterial color="#8d8578" />
      </mesh>
      <mesh position={[0, -0.06, 4]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[8.5, 9.6, 40]} />
        <meshStandardMaterial color="#c2b49a" />
      </mesh>
      {/* the road out of the neighborhood */}
      <mesh position={[0, -0.055, 20]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[5.4, 26]} />
        <meshStandardMaterial color="#8d8578" />
      </mesh>
      {/* court island */}
      <mesh position={[0, 0.02, 4]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[2.2, 24]} />
        <meshStandardMaterial map={grass} color="#b8cba4" />
      </mesh>
      <group position={[0, 0, 4]}>
        <mesh position={[0, 0.9, 0]} castShadow>
          <cylinderGeometry args={[0.16, 0.24, 1.8, 10]} />
          <meshStandardMaterial color="#7a5a3d" flatShading />
        </mesh>
        <mesh position={[0, 2.3, 0]} castShadow>
          <icosahedronGeometry args={[1.25, 0]} />
          <meshStandardMaterial color="#5d8a52" flatShading />
        </mesh>
      </group>

      {/* homes around the top arc of the court, facing the center */}
      {list.map((home, i) => {
        const spread = Math.min(2.4, 0.65 * (n - 1) + 0.001)
        const angle = Math.PI + (i - (n - 1) / 2) * (n > 1 ? spread / (n - 1) : 0)
        const x = Math.sin(angle) * RADIUS
        const z = 4 + Math.cos(angle) * RADIUS
        const lively = Object.values(agents).some(
          (a) => a.homeId === home.id && a.activeSessions > 0
        )
        return (
          <HomeExterior
            key={home.id}
            home={home}
            position={[x, 0, z]}
            rotationY={Math.atan2(-x, 4 - z)}
            lively={lively}
          />
        )
      })}

      <Birds />

      <OrbitControls
        target={[0, 1, 0]}
        enableDamping
        dampingFactor={0.08}
        minDistance={10}
        maxDistance={45}
        minPolarAngle={Math.PI * 0.12}
        maxPolarAngle={Math.PI * 0.44}
      />
    </group>
  )
}
