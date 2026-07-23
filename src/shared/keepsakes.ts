import type { RoomTraces } from './models'

/**
 * Keepsakes: physical objects earned by real events, quietly appearing in an
 * agent's room. No popups, no XP — a home that remembers. Gifts from the
 * user are keepsakes too (kind "gift:<item>").
 */

export interface Keepsake {
  id: string
  agentId: string
  /** e.g. 'first-words', 'bookworm', 'gift:radio' */
  kind: string
  ts: number
  /** Short caption shown when clicked ("Framed: my first journal page"). */
  note: string
}

export interface KeepsakeContext {
  traces: RoomTraces
  journalCount: number
}

export interface EarnedKeepsakeDef {
  kind: string
  note: string
  earned: (ctx: KeepsakeContext) => boolean
}

/** The earnable set. Checks run against lifetime traces — real work only. */
export const EARNED_KEEPSAKES: EarnedKeepsakeDef[] = [
  {
    kind: 'first-words',
    note: 'Framed: the first journal page ever written here.',
    earned: (c) => c.journalCount >= 1
  },
  {
    kind: 'bookworm',
    note: 'A little golden book — one hundred files read.',
    earned: (c) => c.traces.filesRead >= 100
  },
  {
    kind: 'builder',
    note: 'A trophy for two hundred and fifty files written.',
    earned: (c) => c.traces.filesWritten >= 250
  },
  {
    kind: 'survivor',
    note: 'A medal for weathering fifty errors and coming back.',
    earned: (c) => c.traces.errors >= 50
  },
  {
    kind: 'marathoner',
    note: 'The lucky mug — twelve hours of honest work.',
    earned: (c) => c.traces.hoursActive >= 12
  }
]

/** Items the user can gift. All map to real props in the scene. */
export const GIFT_CATALOG = [
  { item: 'radio', label: 'Radio' },
  { item: 'lamp', label: 'Lamp' },
  { item: 'plant', label: 'Plant' },
  { item: 'books', label: 'Books' },
  { item: 'laptop', label: 'Laptop' }
] as const

export type GiftItem = (typeof GIFT_CATALOG)[number]['item']

export function isGiftKind(kind: string): boolean {
  return kind.startsWith('gift:')
}

export function giftNote(item: string): string {
  return `A gift from the human: a ${item}.`
}
