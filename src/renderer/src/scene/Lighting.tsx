import { SoftShadows } from '@react-three/drei'
import type { JSX } from 'react'

/**
 * Golden-hour lighting: warm low sun, cool ambient fill.
 * `soft` enables PCSS soft shadows (real GPUs only — the shader injection is
 * too heavy for software GL); `shadows` can disable shadow casting entirely
 * for safe mode.
 */
export function Lighting({
  soft = true,
  shadows = true
}: {
  soft?: boolean
  shadows?: boolean
}): JSX.Element {
  return (
    <>
      {soft && <SoftShadows size={24} samples={14} focus={0.7} />}
      <ambientLight intensity={0.42} color="#c3ccff" />
      <hemisphereLight intensity={0.5} color="#ffe3ba" groundColor="#5c6b4e" />
      <directionalLight
        position={[13, 10, 9]}
        intensity={2.0}
        color="#ffd0a0"
        castShadow={shadows}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-left={-20}
        shadow-camera-right={20}
        shadow-camera-top={20}
        shadow-camera-bottom={-20}
        shadow-camera-near={1}
        shadow-camera-far={50}
        shadow-bias={-0.00025}
        shadow-radius={3}
      />
    </>
  )
}
