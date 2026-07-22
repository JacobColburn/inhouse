import { createBrain, type Brain } from './agentFsm'
import { anchorsForSlot } from '@renderer/scene/layout'

/**
 * Per-agent brains live outside React state — they are mutated at 60fps by
 * AgentCharacter's useFrame and read by the HUD via light polling.
 */
const brains = new Map<string, Brain>()

export function getBrain(agentId: string, slot = 0): Brain {
  let b = brains.get(agentId)
  if (!b) {
    b = createBrain(agentId, anchorsForSlot(slot), performance.now())
    brains.set(agentId, b)
  }
  return b
}

export function allBrains(): ReadonlyMap<string, Brain> {
  return brains
}
