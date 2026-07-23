import type { EventKind } from '@shared/events'

/**
 * Mood is a single subtle scalar in [-1, 1] that decays toward neutral.
 * It shows only in posture, face, and animation pacing — never as a meter.
 */
export const MOOD_DECAY_PER_SEC = 0.02

const MOOD_IMPULSE: Partial<Record<EventKind, number>> = {
  error: -0.3,
  file_write: 0.05,
  file_edit: 0.05,
  session_start: 0.1,
  session_end: 0.05,
  gift: 0.6
}

export function moodImpulse(kind: EventKind): number {
  return MOOD_IMPULSE[kind] ?? 0
}

export function applyMood(mood: number, kind: EventKind): number {
  return clampMood(mood + moodImpulse(kind))
}

export function decayMood(mood: number, dtSec: number): number {
  const decay = MOOD_DECAY_PER_SEC * dtSec
  if (mood > 0) return Math.max(0, mood - decay)
  if (mood < 0) return Math.min(0, mood + decay)
  return 0
}

export function clampMood(mood: number): number {
  return Math.max(-1, Math.min(1, mood))
}

export type Expression = 'happy' | 'content' | 'neutral' | 'grumpy' | 'upset'

export function expressionFor(mood: number, sleeping: boolean): Expression {
  if (sleeping) return 'neutral'
  if (mood > 0.45) return 'happy'
  if (mood > 0.12) return 'content'
  if (mood < -0.45) return 'upset'
  if (mood < -0.12) return 'grumpy'
  return 'neutral'
}
