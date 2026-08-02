import { Box3, Color, Mesh, SkinnedMesh, Vector3, type Object3D } from 'three'
import type { MeshStandardMaterial } from 'three'
import { SkeletonUtils } from 'three-stdlib'

/** The shared Quaternius robot GLB (CC0), used both in-scene and in the resident preview. */
export const ROBOT_URL = 'models/characters/robot.glb'

/**
 * Clone the robot GLB scene, tint its 'Main'-named materials to `color`, and
 * normalize it to `targetHeight` with feet at y=0. Shared by AgentCharacter
 * (in-scene) and ResidentModal (the customize-panel preview).
 */
export function tintedRobotClone(scene: Object3D, color: string, targetHeight: number): Object3D {
  const clone = SkeletonUtils.clone(scene) as Object3D
  clone.traverse((o) => {
    if (o instanceof Mesh || o instanceof SkinnedMesh) {
      o.castShadow = true
      o.receiveShadow = true
      const mats = Array.isArray(o.material) ? o.material : [o.material]
      const tintedMats = mats.map((m) => {
        const mat = m as MeshStandardMaterial
        if (mat.name !== 'Main') return mat
        const tinted = mat.clone()
        tinted.color = new Color(color)
        return tinted
      })
      o.material = Array.isArray(o.material) ? tintedMats : tintedMats[0]
    }
  })
  const box = new Box3().setFromObject(clone)
  const size = new Vector3()
  box.getSize(size)
  const s = size.y > 0 ? targetHeight / size.y : 1
  clone.scale.setScalar(s)
  clone.position.y = -box.min.y * s
  return clone
}
