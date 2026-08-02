import type { Performance, Phase } from './agentFsm'

/**
 * Ephemeral desk mess: soda cans while hacking, crumpled paper thrown at
 * (or past) the trash bin while typing. Pure and rand-injected, same shape
 * as thoughts.ts — the caller (AgentCharacter) owns the persistent bits
 * (current item list from the store, last-spawn timestamp) and applies the
 * returned instructions.
 */

export type MessKind = 'can' | 'paperBin' | 'paperFloor'

export interface MessItem {
  id: string
  kind: MessKind
  spawnedAt: number
  jitter: { x: number; z: number }
}

export interface MessState {
  items: MessItem[]
  lastMessAt: number
}

export interface StepMessArgs {
  now: number
  phase: Phase
  performance?: Performance
  sessionActive: boolean
  rand: () => number
}

export interface StepMessResult {
  spawn?: MessItem
  clear?: boolean
  throwGesture?: boolean
}

const MIN_COOLDOWN_MS = 60_000
const MAX_COOLDOWN_MS = 150_000
const CAP = 4
const MISS_RATE = 0.35

function randomCooldown(rand: () => number): number {
  return MIN_COOLDOWN_MS + rand() * (MAX_COOLDOWN_MS - MIN_COOLDOWN_MS)
}

function makeItem(kind: MessKind, now: number, rand: () => number): MessItem {
  return {
    id: `${kind}-${Math.floor(now)}-${Math.floor(rand() * 1_000_000)}`,
    kind,
    spawnedAt: now,
    jitter: { x: (rand() - 0.5) * 0.3, z: (rand() - 0.5) * 0.3 }
  }
}

export function stepMess(state: MessState, args: StepMessArgs): StepMessResult {
  if (args.phase === 'sleeping') return { clear: true }

  const spawning =
    args.sessionActive &&
    args.phase === 'performing' &&
    (args.performance === 'type' || args.performance === 'hack')
  if (!spawning) return {}
  if (state.items.length >= CAP) return {} // silent past cap

  const elapsed = args.now - state.lastMessAt
  if (elapsed < randomCooldown(args.rand)) return {}

  if (args.performance === 'hack') {
    return { spawn: makeItem('can', args.now, args.rand) }
  }

  // typing: a crumpled draft gets tossed toward the bin
  const missed = args.rand() < MISS_RATE
  const spawn = makeItem(missed ? 'paperFloor' : 'paperBin', args.now, args.rand)
  return { spawn, throwGesture: true }
}
