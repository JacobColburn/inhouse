import type { Performance, Phase } from './agentFsm'

/**
 * Idle "thought" bubbles — a quieter, more interior counterpart to the
 * action bubbles (file names, commands, !, ?) the FSM already shows.
 * Pure and rand-injected so it's fully testable without a clock or store.
 */

const ERROR_THOUGHTS = [
  'man, this project is hard',
  'that was not the plan…',
  'ok. breathe.',
  "why won't you just work"
]

const SEARCHING_THOUGHTS = ['how should I do this?', 'where did I put that…', 'hmm, let me think']

const LONG_SESSION_THOUGHTS = [
  'coffee would be nice',
  'deep in it now',
  "one more thing and I'll stretch"
]

const IDLE_THOUGHTS = [
  'nice day out',
  'should water the plant',
  'quiet around here',
  "five minutes won't hurt"
]

const MIN_COOLDOWN_MS = 45_000
const MAX_COOLDOWN_MS = 90_000
const ERROR_WINDOW_MS = 60_000
const LONG_SESSION_MS = 30 * 60 * 1000

export interface PickThoughtArgs {
  now: number
  lastThoughtAt: number
  recentErrorAt: number
  sessionStartedAt: number
  phase: Phase
  performance?: Performance
  rand: () => number
}

export interface ThoughtPick {
  text: string
  nextCooldownMs: number
}

function randomCooldown(rand: () => number): number {
  return MIN_COOLDOWN_MS + rand() * (MAX_COOLDOWN_MS - MIN_COOLDOWN_MS)
}

function poolFor(args: PickThoughtArgs): string[] {
  if (args.now - args.recentErrorAt <= ERROR_WINDOW_MS) return ERROR_THOUGHTS
  if (args.performance === 'rummage') return SEARCHING_THOUGHTS
  if (args.now - args.sessionStartedAt > LONG_SESSION_MS) return LONG_SESSION_THOUGHTS
  return IDLE_THOUGHTS
}

/**
 * Decide whether an agent should think something right now. Gated by a
 * randomized 45-90s cooldown since the last thought; when it fires, picks
 * a pool by priority (error > searching > longSession > idle) and a line
 * from it. Never called while sleeping or over a live action bubble — that's
 * the caller's job (agentFsm.ts), same as the rest of the FSM's guards.
 */
export function pickThought(args: PickThoughtArgs): ThoughtPick | null {
  const elapsed = args.now - args.lastThoughtAt
  if (elapsed < randomCooldown(args.rand)) return null

  const pool = poolFor(args)
  const text = pool[Math.floor(args.rand() * pool.length) % pool.length]
  return { text, nextCooldownMs: randomCooldown(args.rand) }
}
