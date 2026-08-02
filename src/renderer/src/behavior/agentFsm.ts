import type { EventKind } from '@shared/events'
import type { ActivityBucket, ActivitySummary } from './coalescer'
import { decayMood } from './mood'
import { pickThought } from './thoughts'

/**
 * Per-agent behavior brain, stepped every frame in room-local coordinates.
 * (Characters are children of their room group, so no world math needed.)
 */

export type AnchorName =
  | 'desk'
  | 'bookshelf'
  | 'bed'
  | 'board'
  | 'terminal'
  | 'window'
  | 'center'
  | 'sofa'
  | 'sofa2'
  | 'whiteboard'
  | 'commons'

export interface Vec2 {
  x: number
  z: number
}

export interface Anchor {
  pos: Vec2
  /** Yaw the character should face while performing here (radians; 0 faces +z). */
  facing: number
  /** Which zone this anchor is in (room slot, or the common room). */
  zone?: number
}

export type AnchorMap = Record<AnchorName, Anchor>

export type Performance =
  | 'read'
  | 'type'
  | 'hack'
  | 'rummage'
  | 'gaze'
  | 'tinker'
  | 'frustrated'
  | 'wait'
  | 'putter'
  | 'lounge'
  | 'celebrate'
  | 'sleep'
  | 'wake'

export type Phase = 'sleeping' | 'waking' | 'idle' | 'walking' | 'performing'

export type BubbleKind = 'action' | 'thought'

export interface Brain {
  agentId: string
  phase: Phase
  pos: Vec2
  facing: number
  /** Where we're headed and what we'll do when we arrive. */
  target?: { anchor: AnchorName; then: Performance }
  /** Remaining waypoints (world coords) on the way to the target. */
  routeLeft?: Vec2[]
  performance?: Performance
  performUntil: number
  currentAnchor?: AnchorName
  idleUntil: number
  bubble?: string
  bubbleKind: BubbleKind
  bubbleUntil: number
  lastEventAt: number
  /** Set true while the agent's session is waiting on a permission prompt. */
  waitingPermission: boolean
  /** Subtle mood scalar in [-1,1]; decays toward 0. Shown in face/posture only. */
  mood: number
  /** When the last idle "thought" bubble fired (thoughts.ts cooldown gate). */
  lastThoughtAt: number
  /** When frustration last started — feeds the thought pool's error window. */
  recentErrorAt: number
  /** When this agent last woke up — feeds the thought pool's long-session window. */
  sessionStartedAt: number
  /**
   * A brief animation override, set/cleared by AgentCharacter in response to
   * mess.ts (e.g. throwing paper at the bin). The FSM never reads or writes
   * this — it only exists so clipFor can override the clip for a moment.
   */
  gesture?: { name: string; until: number }
}

export interface StepContext {
  now: number
  dt: number
  bucket: ActivityBucket
  anchors: AnchorMap
  /** Does this agent have any live session right now? */
  sessionActive: boolean
  /**
   * Waypoint router between two world points (crossing door gaps).
   * Defaults to a straight line when omitted (unit tests, simple setups).
   */
  route?: (from: Vec2, to: Vec2) => Vec2[]
  /** Idle wander destinations; off-duty agents may roam farther afield. */
  putterSpots?: AnchorName[]
}

const WALK_SPEED = 1.8 // units/sec
const ARRIVE_DIST = 0.08
const TURN_SPEED = 10 // rad/sec toward walk direction / anchor facing
const SLEEP_AFTER_IDLE_MS = 5 * 60 * 1000
const BUBBLE_MS = 3200
const THOUGHT_BUBBLE_MS = 4500

const ACTIVITY_ANCHOR: Partial<Record<EventKind, { anchor: AnchorName; perf: Performance }>> = {
  file_read: { anchor: 'bookshelf', perf: 'read' },
  file_write: { anchor: 'desk', perf: 'type' },
  file_edit: { anchor: 'desk', perf: 'type' },
  command_run: { anchor: 'terminal', perf: 'hack' },
  search: { anchor: 'board', perf: 'rummage' },
  web_fetch: { anchor: 'window', perf: 'gaze' },
  gift: { anchor: 'center', perf: 'celebrate' },
  tool_other: { anchor: 'desk', perf: 'tinker' }
}

const PERF_DURATION: Record<Performance, number> = {
  read: 4200,
  type: 6000,
  hack: 4200,
  rummage: 3600,
  gaze: 4000,
  tinker: 3600,
  frustrated: 2600,
  wait: 2000,
  putter: 3200,
  lounge: 12000,
  celebrate: 5200,
  sleep: Infinity,
  wake: 1400
}

/** While working: stay near the work. Off duty: the whole house is theirs. */
const ON_DUTY_SPOTS: AnchorName[] = ['window', 'board', 'center', 'bookshelf']
const OFF_DUTY_SPOTS: AnchorName[] = [
  'window',
  'bookshelf',
  'center',
  'sofa',
  'sofa2',
  'whiteboard',
  'commons'
]

/** What to do upon arriving somewhere while idle. */
function putterPerformanceFor(anchor: AnchorName): Performance {
  return anchor === 'sofa' || anchor === 'sofa2' ? 'lounge' : 'putter'
}

export function createBrain(agentId: string, anchors: AnchorMap, now: number): Brain {
  return {
    agentId,
    phase: 'sleeping',
    pos: { ...anchors.bed.pos },
    facing: anchors.bed.facing,
    performance: 'sleep',
    performUntil: Infinity,
    currentAnchor: 'bed',
    idleUntil: 0,
    bubbleKind: 'action',
    bubbleUntil: 0,
    lastEventAt: 0,
    waitingPermission: false,
    mood: 0,
    lastThoughtAt: 0,
    recentErrorAt: -Infinity,
    sessionStartedAt: 0
  }
}

function setBubble(
  brain: Brain,
  text: string | undefined,
  now: number,
  kind: BubbleKind = 'action',
  duration = BUBBLE_MS
): void {
  brain.bubble = text
  brain.bubbleKind = kind
  brain.bubbleUntil = text ? now + duration : 0
}

/** Attempt an idle "thought" bubble — never over a live bubble, never while asleep. */
function tryThought(brain: Brain, ctx: StepContext): void {
  if (brain.phase === 'sleeping') return
  if (brain.bubble && ctx.now < brain.bubbleUntil) return
  const pick = pickThought({
    now: ctx.now,
    lastThoughtAt: brain.lastThoughtAt,
    recentErrorAt: brain.recentErrorAt,
    sessionStartedAt: brain.sessionStartedAt,
    phase: brain.phase,
    performance: brain.performance,
    rand: Math.random
  })
  if (!pick) return
  brain.lastThoughtAt = ctx.now
  setBubble(brain, pick.text, ctx.now, 'thought', THOUGHT_BUBBLE_MS)
}

function bubbleForSummary(s: ActivitySummary): string | undefined {
  if (s.lastFile) return s.lastFile
  if (s.lastCommand) return `$ ${s.lastCommand}`
  return undefined
}

function startWalk(brain: Brain, anchor: AnchorName, then: Performance, ctx: StepContext): void {
  brain.phase = 'walking'
  brain.target = { anchor, then }
  const dest = ctx.anchors[anchor].pos
  brain.routeLeft = ctx.route ? ctx.route(brain.pos, dest) : [dest]
}

function startPerformance(brain: Brain, perf: Performance, anchor: AnchorName | undefined, now: number): void {
  brain.phase = perf === 'sleep' ? 'sleeping' : 'performing'
  brain.performance = perf
  brain.performUntil = now + PERF_DURATION[perf]
  brain.currentAnchor = anchor
}

/** Decide what to do with a pulled summary. Returns true if it produced an action. */
function actOnSummary(brain: Brain, s: ActivitySummary, ctx: StepContext): boolean {
  brain.waitingPermission = s.permissionWait

  if (s.total > 0) brain.lastEventAt = ctx.now

  if (s.hadError) {
    // Frustration happens in place — the work went wrong wherever they are.
    setBubble(brain, '!', ctx.now)
    brain.recentErrorAt = ctx.now
    startPerformance(brain, 'frustrated', brain.currentAnchor, ctx.now)
    return true
  }

  if (s.dominant) {
    const map = ACTIVITY_ANCHOR[s.dominant]
    if (map) {
      setBubble(brain, s.dominant === 'gift' ? '🎁' : bubbleForSummary(s), ctx.now)
      if (brain.currentAnchor === map.anchor && brain.phase === 'performing' && brain.performance === map.perf) {
        // Same prop, same activity: extend the performance instead of re-walking.
        brain.performUntil = ctx.now + PERF_DURATION[map.perf]
      } else {
        startWalk(brain, map.anchor, map.perf, ctx)
      }
      return true
    }
  }

  return false
}

function goIdle(brain: Brain, now: number, minMs = 1500, maxMs = 4000): void {
  brain.phase = 'idle'
  brain.performance = undefined
  brain.idleUntil = now + minMs + Math.random() * (maxMs - minMs)
}

export function stepBrain(brain: Brain, ctx: StepContext): void {
  const { now, dt, bucket, anchors } = ctx

  brain.mood = decayMood(brain.mood, dt)
  if (brain.bubbleUntil && now > brain.bubbleUntil) setBubble(brain, undefined, now)

  // A sticky error interrupts anything except an already-running frustration.
  if (bucket.hasStickyError() && brain.performance !== 'frustrated' && brain.phase !== 'sleeping') {
    bucket.consumeError()
    setBubble(brain, '!', now)
    brain.recentErrorAt = now
    startPerformance(brain, 'frustrated', brain.currentAnchor, now)
    return
  }

  switch (brain.phase) {
    case 'sleeping': {
      if (bucket.hasActivity() || ctx.sessionActive) {
        setBubble(brain, undefined, now)
        brain.sessionStartedAt = now
        startPerformance(brain, 'wake', 'bed', now)
        brain.phase = 'waking'
      }
      break
    }

    case 'waking': {
      if (now >= brain.performUntil) goIdle(brain, now, 300, 800)
      break
    }

    case 'idle': {
      if (now < brain.idleUntil) break
      const summary = bucket.pull()
      if (actOnSummary(brain, summary, ctx)) break

      if (brain.waitingPermission) {
        setBubble(brain, '?', now)
        startPerformance(brain, 'wait', brain.currentAnchor, now)
        break
      }

      // Nothing happening. Session over + long quiet -> bed. Otherwise putter
      // (off-duty agents may head for the common room and lounge a while).
      const quietMs = now - brain.lastEventAt
      if (!ctx.sessionActive && quietMs > SLEEP_AFTER_IDLE_MS) {
        startWalk(brain, 'bed', 'sleep', ctx)
        break
      }
      tryThought(brain, ctx)
      if (Math.random() < 0.45) {
        const spots =
          ctx.putterSpots ?? (ctx.sessionActive ? ON_DUTY_SPOTS : OFF_DUTY_SPOTS)
        const spot = spots[Math.floor(Math.random() * spots.length)]
        startWalk(brain, spot, putterPerformanceFor(spot), ctx)
      } else {
        goIdle(brain, now, 2500, 6000)
      }
      break
    }

    case 'walking': {
      const target = brain.target
      if (!target) {
        goIdle(brain, now)
        break
      }
      const waypoints = brain.routeLeft ?? [anchors[target.anchor].pos]
      const next = waypoints[0]
      const dx = next.x - brain.pos.x
      const dz = next.z - brain.pos.z
      const dist = Math.hypot(dx, dz)
      if (dist < ARRIVE_DIST) {
        waypoints.shift()
        if (waypoints.length > 0) break // continue toward the next waypoint
        brain.pos = { ...anchors[target.anchor].pos }
        brain.facing = anchors[target.anchor].facing
        if (target.then === 'sleep') {
          setBubble(brain, 'Zzz', now)
          brain.bubbleUntil = Infinity
          startPerformance(brain, 'sleep', target.anchor, now)
        } else {
          startPerformance(brain, target.then, target.anchor, now)
          if (target.then === 'putter' || target.then === 'lounge') tryThought(brain, ctx)
        }
        brain.target = undefined
        brain.routeLeft = undefined
        break
      }
      const step = Math.min(dist, WALK_SPEED * dt)
      brain.pos.x += (dx / dist) * step
      brain.pos.z += (dz / dist) * step
      const walkYaw = Math.atan2(dx, dz)
      brain.facing = turnToward(brain.facing, walkYaw, TURN_SPEED * dt)
      break
    }

    case 'performing': {
      if (now < brain.performUntil) break
      // Performance finished — is there more of the same (or something new)?
      const summary = bucket.pull()
      if (!actOnSummary(brain, summary, ctx)) goIdle(brain, now)
      break
    }
  }
}

export function turnToward(current: number, target: number, maxDelta: number): number {
  let diff = target - current
  while (diff > Math.PI) diff -= Math.PI * 2
  while (diff < -Math.PI) diff += Math.PI * 2
  if (Math.abs(diff) <= maxDelta) return target
  return current + Math.sign(diff) * maxDelta
}
