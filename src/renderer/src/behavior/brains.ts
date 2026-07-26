import { createBrain, type Brain } from './agentFsm'
import { anchorsForSlot } from '@renderer/scene/layout'

/**
 * Per-agent brains live outside React state — they are mutated at 60fps by
 * AgentCharacter's useFrame and read by the HUD via light polling. A brain
 * is rebuilt when its agent moves to a different room/home (anchors change).
 */
const brains = new Map<string, { brain: Brain; slot: number }>()

export function getBrain(agentId: string, slot = 0): Brain {
  let entry = brains.get(agentId)
  if (!entry || entry.slot !== slot) {
    entry = { brain: createBrain(agentId, anchorsForSlot(slot), performance.now()), slot }
    brains.set(agentId, entry)
  }
  return entry.brain
}

export function allBrains(): ReadonlyMap<string, Brain> {
  return new Map([...brains].map(([id, e]) => [id, e.brain]))
}
