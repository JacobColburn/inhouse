import { useMemo, useRef, type JSX } from 'react'
import { useFrame } from '@react-three/fiber'
import { RoundedBox } from '@react-three/drei'
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  RepeatWrapping,
  SRGBColorSpace,
  type Group,
  type Points
} from 'three'
import { useWorldStore } from '@renderer/state/worldStore'
import { HAS_FULL_GPU } from '@renderer/gpu'

/**
 * Everything outside the house: textured lawn, a stone path to a mailbox,
 * scattered trees and bushes, neighbor cottages glowing on the horizon, and
 * drifting fireflies. This is what keeps the diorama from floating in a void.
 */

export function grassTexture(): CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#7da069'
  ctx.fillRect(0, 0, size, size)
  // soft tonal blotches — kills the flat "vector green" look
  const tones = ['#77996347', '#86ab7040', '#6f94603d', '#8fb27a33']
  let seed = 7
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let i = 0; i < 260; i++) {
    ctx.fillStyle = tones[i % tones.length]
    const r = 4 + rand() * 22
    ctx.beginPath()
    ctx.ellipse(rand() * size, rand() * size, r, r * (0.5 + rand() * 0.6), rand() * Math.PI, 0, Math.PI * 2)
    ctx.fill()
  }
  const tex = new CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.repeat.set(14, 14)
  tex.colorSpace = SRGBColorSpace
  return tex
}

function Tree({
  position,
  scale = 1,
  tint = 0
}: {
  position: [number, number, number]
  scale?: number
  tint?: number
}): JSX.Element {
  const greens = ['#5d8a52', '#6a9a5b', '#54804d']
  const g = greens[tint % greens.length]
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.7, 0]} castShadow>
        <cylinderGeometry args={[0.14, 0.2, 1.4, 10]} />
        <meshStandardMaterial color="#7a5a3d" flatShading />
      </mesh>
      <mesh position={[0, 1.85, 0]} castShadow>
        <icosahedronGeometry args={[0.95, 0]} />
        <meshStandardMaterial color={g} flatShading />
      </mesh>
      <mesh position={[0.45, 1.35, 0.25]} castShadow>
        <icosahedronGeometry args={[0.55, 0]} />
        <meshStandardMaterial color={greens[(tint + 1) % greens.length]} flatShading />
      </mesh>
    </group>
  )
}

function Bush({ position, scale = 1 }: { position: [number, number, number]; scale?: number }): JSX.Element {
  return (
    <mesh position={position} scale={[scale, scale * 0.7, scale]} castShadow>
      <icosahedronGeometry args={[0.5, 0]} />
      <meshStandardMaterial color="#6a9a5b" flatShading />
    </mesh>
  )
}

function Mailbox(): JSX.Element {
  const mailUnread = useWorldStore((s) => s.mailUnread)
  const setOverlay = useWorldStore((s) => s.setOverlay)
  const flag = useRef<Group>(null)

  useFrame((_, dt) => {
    if (!flag.current) return
    // flag swings up when there's unread mail, folds down when read
    const target = mailUnread > 0 ? 0.25 : 2.0
    flag.current.rotation.z += (target - flag.current.rotation.z) * Math.min(dt * 4, 1)
  })

  return (
    <group
      position={[1.1, 0, 9.2]}
      rotation={[0, -0.35, 0]}
      onClick={(e) => {
        e.stopPropagation()
        setOverlay({ type: 'mail', agentId: '' })
      }}
    >
      <mesh position={[0, 0.55, 0]} castShadow>
        <boxGeometry args={[0.09, 1.1, 0.09]} />
        <meshStandardMaterial color="#7a5a3d" flatShading />
      </mesh>
      <RoundedBox
        args={[0.36, 0.3, 0.56]}
        radius={0.03}
        smoothness={2}
        position={[0, 1.18, 0]}
        castShadow
      >
        <meshStandardMaterial
          color="#e8e2d2"
          flatShading
          emissive={mailUnread > 0 ? '#ffb347' : '#000000'}
          emissiveIntensity={mailUnread > 0 ? 0.25 : 0}
        />
      </RoundedBox>
      <mesh position={[0, 1.35, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.18, 0.56, 16, 1, false, 0, Math.PI]} />
        <meshStandardMaterial color="#d8d0bc" flatShading />
      </mesh>
      {/* little red flag, hinged at its base */}
      <group ref={flag} position={[0.21, 1.18, -0.12]} rotation={[0, 0, 2.0]}>
        <mesh position={[0, 0.15, 0]} castShadow>
          <boxGeometry args={[0.035, 0.3, 0.035]} />
          <meshStandardMaterial color="#c94f4f" flatShading />
        </mesh>
        <mesh position={[0, 0.3, 0.06]} castShadow>
          <boxGeometry args={[0.02, 0.1, 0.16]} />
          <meshStandardMaterial color="#c94f4f" flatShading />
        </mesh>
      </group>
    </group>
  )
}

function Cottage({
  position,
  rotationY = 0,
  body = '#d9c1a3',
  roof = '#a06a56'
}: {
  position: [number, number, number]
  rotationY?: number
  body?: string
  roof?: string
}): JSX.Element {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <RoundedBox args={[3.2, 2.2, 2.6]} radius={0.06} smoothness={2} position={[0, 1.1, 0]} castShadow>
        <meshStandardMaterial color={body} flatShading />
      </RoundedBox>
      <mesh position={[0, 2.8, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[2.6, 1.5, 4]} />
        <meshStandardMaterial color={roof} flatShading />
      </mesh>
      <mesh position={[0.9, 3.1, 0.5]} castShadow>
        <boxGeometry args={[0.35, 0.8, 0.35]} />
        <meshStandardMaterial color="#8a6a58" flatShading />
      </mesh>
      {/* warm windows — neighbors are home */}
      {[-0.8, 0.8].map((x, i) => (
        <mesh key={i} position={[x, 1.15, 1.32]}>
          <planeGeometry args={[0.5, 0.6]} />
          <meshStandardMaterial color="#ffdf9e" emissive="#ffc86e" emissiveIntensity={1.4} />
        </mesh>
      ))}
    </group>
  )
}

function Fireflies(): JSX.Element {
  const ref = useRef<Points>(null)
  const { geometry, seeds } = useMemo(() => {
    const count = 42
    const pos = new Float32Array(count * 3)
    const seeds: number[] = []
    let seed = 13
    const rand = (): number => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rand() - 0.5) * 34
      pos[i * 3 + 1] = 0.4 + rand() * 2.2
      pos[i * 3 + 2] = (rand() - 0.5) * 30
      seeds.push(rand() * Math.PI * 2)
    }
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(pos, 3))
    return { geometry, seeds }
  }, [])

  useFrame(({ clock }) => {
    const p = ref.current
    if (!p) return
    const t = clock.elapsedTime
    const arr = (p.geometry.getAttribute('position') as BufferAttribute).array as Float32Array
    for (let i = 0; i < seeds.length; i++) {
      arr[i * 3] += Math.sin(t * 0.35 + seeds[i]) * 0.004
      arr[i * 3 + 1] += Math.cos(t * 0.5 + seeds[i] * 2) * 0.003
      arr[i * 3 + 2] += Math.cos(t * 0.3 + seeds[i]) * 0.004
    }
    p.geometry.getAttribute('position').needsUpdate = true
    const mat = p.material as { opacity: number }
    mat.opacity = 0.55 + Math.sin(t * 1.7) * 0.25
  })

  return (
    <points ref={ref} geometry={geometry}>
      <pointsMaterial color="#ffe89e" size={0.09} transparent opacity={0.7} sizeAttenuation />
    </points>
  )
}

export function Outdoors(): JSX.Element {
  const setFocusSlot = useWorldStore((s) => s.setFocusSlot)
  const grass = useMemo(grassTexture, [])

  return (
    <group>
      {/* lawn stretching to the foggy horizon */}
      <mesh
        position={[0, -0.12, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
        onClick={() => setFocusSlot(null)}
      >
        <planeGeometry args={[220, 220]} />
        <meshStandardMaterial map={grass} color="#c9d6b8" />
      </mesh>

      {/* stone path from the front of the house to the mailbox */}
      {Array.from({ length: 6 }).map((_, i) => (
        <mesh
          key={i}
          position={[0.15 + Math.sin(i * 1.7) * 0.28, -0.06, 4.6 + i * 0.85]}
          rotation={[-Math.PI / 2, 0, i * 0.6]}
          receiveShadow
        >
          <circleGeometry args={[0.34 - (i % 2) * 0.05, 7]} />
          <meshStandardMaterial color="#c2b49a" flatShading />
        </mesh>
      ))}
      <Mailbox />

      {/* yard planting */}
      <Tree position={[-9.5, 0, 6.5]} scale={1.25} tint={0} />
      <Tree position={[8.8, 0, 7.8]} scale={1.05} tint={1} />
      <Tree position={[-13.5, 0, -2.5]} scale={1.5} tint={2} />
      <Tree position={[14.2, 0, -4.8]} scale={1.35} tint={1} />
      <Tree position={[4.5, 0, -13.5]} scale={1.2} tint={0} />
      <Bush position={[-6.8, 0.15, 5.2]} />
      <Bush position={[7.2, 0.12, 5.6]} scale={0.8} />
      <Bush position={[2.4, 0.15, 8.6]} scale={0.7} />
      <Bush position={[-11.8, 0.18, 2.2]} scale={1.1} />

      {/* the neighborhood, softened by fog */}
      <Cottage position={[-20, 0, -14]} rotationY={0.5} />
      <Cottage position={[19, 0, -16]} rotationY={-0.4} body="#c9b4d9" roof="#7a5a78" />
      <Cottage position={[26, 0, 2]} rotationY={-1.1} body="#b8cdd9" roof="#5a6f7a" />

      {HAS_FULL_GPU && <Fireflies />}
    </group>
  )
}
