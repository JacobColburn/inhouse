import { describe, expect, it } from 'vitest'
import {
  EARNED_KEEPSAKES,
  giftNote,
  isGiftKind,
  type KeepsakeContext
} from '../src/shared/keepsakes'
import { defaultTraces } from '../src/shared/models'

function ctx(overrides: Partial<KeepsakeContext['traces']>, journalCount = 0): KeepsakeContext {
  return { traces: { ...defaultTraces('a1'), ...overrides }, journalCount }
}

describe('earned keepsakes', () => {
  it('nothing is earned on a fresh room', () => {
    const fresh = ctx({})
    expect(EARNED_KEEPSAKES.filter((d) => d.earned(fresh))).toHaveLength(0)
  })

  it('first journal entry earns the framed page', () => {
    const c = ctx({}, 1)
    expect(EARNED_KEEPSAKES.find((d) => d.kind === 'first-words')!.earned(c)).toBe(true)
  })

  it('thresholds gate the work keepsakes', () => {
    expect(
      EARNED_KEEPSAKES.find((d) => d.kind === 'bookworm')!.earned(ctx({ filesRead: 99 }))
    ).toBe(false)
    expect(
      EARNED_KEEPSAKES.find((d) => d.kind === 'bookworm')!.earned(ctx({ filesRead: 100 }))
    ).toBe(true)
    expect(
      EARNED_KEEPSAKES.find((d) => d.kind === 'survivor')!.earned(ctx({ errors: 50 }))
    ).toBe(true)
    expect(
      EARNED_KEEPSAKES.find((d) => d.kind === 'marathoner')!.earned(ctx({ hoursActive: 12 }))
    ).toBe(true)
  })

  it('every def has a unique kind and a human note', () => {
    const kinds = EARNED_KEEPSAKES.map((d) => d.kind)
    expect(new Set(kinds).size).toBe(kinds.length)
    for (const d of EARNED_KEEPSAKES) expect(d.note.length).toBeGreaterThan(10)
  })
})

describe('gifts', () => {
  it('marks gift kinds and writes notes', () => {
    expect(isGiftKind('gift:radio')).toBe(true)
    expect(isGiftKind('bookworm')).toBe(false)
    expect(giftNote('radio')).toContain('radio')
  })
})
