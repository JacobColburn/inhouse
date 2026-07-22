import { useGLTF } from '@react-three/drei'
import { useMemo, type JSX } from 'react'
import { Box3, Color, Group, Mesh, Vector3, type MeshStandardMaterial } from 'three'
import type { ThreeElements } from '@react-three/fiber'

type GroupProps = ThreeElements['group']

/**
 * Kenney Furniture Kit pieces (CC0, kenney.nl), vendored as self-contained
 * GLBs under public/models/furniture. Each <Prop> deep-clones the loaded
 * scene so many rooms can share one asset.
 */
export interface PropTint {
  /** Node name inside the model to tint (e.g. the bed's 'cover'), or '*' for all. */
  node: string
  color: string
  /** 0..1 blend toward the tint color (default 0.55). */
  amount?: number
}

export function Prop({
  name,
  tint,
  ...group
}: { name: string; tint?: PropTint } & GroupProps): JSX.Element {
  // A bad name must never take down the whole scene — fall back visibly.
  if (!FURNITURE.includes(name as (typeof FURNITURE)[number])) {
    console.warn(`[termispoof] unknown prop "${name}", substituting plant`)
    name = 'plantSmall1'
  }
  const { scene } = useGLTF(`models/furniture/${name}.glb`)
  const obj = useMemo(() => {
    const clone = scene.clone(true)
    clone.traverse((o) => {
      if (o instanceof Mesh) {
        o.castShadow = true
        o.receiveShadow = true
      }
    })
    if (tint) {
      const target = new Color(tint.color)
      const amount = tint.amount ?? 0.55
      const tintMat = (m: MeshStandardMaterial): MeshStandardMaterial => {
        const c = m.clone()
        c.color.lerp(target, amount)
        return c
      }
      clone.traverse((o) => {
        if (!(o instanceof Mesh)) return
        const inNode =
          tint.node === '*' ||
          o.name === tint.node ||
          !!o.parent?.name?.startsWith(tint.node)
        if (!inNode) return
        o.material = Array.isArray(o.material)
          ? o.material.map((m) => tintMat(m as MeshStandardMaterial))
          : tintMat(o.material as MeshStandardMaterial)
      })
    }
    // Kenney kit models have corner origins — recenter so the footprint is
    // centered on x/z and sits on y=0, making placement math sane.
    const box = new Box3().setFromObject(clone)
    const center = new Vector3()
    box.getCenter(center)
    clone.position.set(-center.x, -box.min.y, -center.z)
    const wrapper = new Group()
    wrapper.add(clone)
    return wrapper
  }, [scene, tint?.node, tint?.color, tint?.amount])
  return (
    <group {...group}>
      <primitive object={obj} />
    </group>
  )
}

export const FURNITURE = [
  'desk',
  'chairDesk',
  'computerScreen',
  'computerKeyboard',
  'bookcaseOpen',
  'books',
  'bedSingle',
  'pillow',
  'cabinetBedDrawerTable',
  'televisionVintage',
  'tableCoffee',
  'loungeSofa',
  'lampRoundFloor',
  'lampRoundTable',
  'plantSmall1',
  'plantSmall2',
  'plantSmall3',
  'rugRounded',
  'rugRound',
  'rugRectangle',
  'lampSquareFloor',
  'laptop',
  'radio'
] as const

for (const name of FURNITURE) {
  useGLTF.preload(`models/furniture/${name}.glb`)
}
