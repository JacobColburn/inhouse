import { describe, expect, it } from 'vitest'
import { pickThought, type PickThoughtArgs } from '../src/renderer/src/behavior/thoughts'

const BASE: PickThoughtArgs = {
  now: 10_000_000,
  lastThoughtAt: 0,
  recentErrorAt: -Infinity,
  sessionStartedAt: 10_000_000,
  phase: 'idle',
  performance: undefined,
  rand: () => 0
}

describe('pickThought — cooldown', () => {
  it('stays null right up to the cooldown boundary (rand=0 -> 45s floor)', () => {
    const args = { ...BASE, lastThoughtAt: BASE.now - 44_999 }
    expect(pickThought(args)).toBeNull()
  })

  it('fires once elapsed time reaches the cooldown', () => {
    const args = { ...BASE, lastThoughtAt: BASE.now - 45_000 }
    expect(pickThought(args)).not.toBeNull()
  })

  it('nextCooldownMs is within the randomized 45-90s window', () => {
    const args = { ...BASE, lastThoughtAt: BASE.now - 90_000, rand: () => 0.5 }
    const pick = pickThought(args)
    expect(pick).not.toBeNull()
    expect(pick!.nextCooldownMs).toBeGreaterThanOrEqual(45_000)
    expect(pick!.nextCooldownMs).toBeLessThanOrEqual(90_000)
  })

  it('is null anywhere inside a longer cooldown window', () => {
    // rand() always returns 1 -> cooldown pegged to the 90s ceiling
    const args = { ...BASE, lastThoughtAt: BASE.now - 60_000, rand: () => 1 }
    expect(pickThought(args)).toBeNull()
  })
})

describe('pickThought — precedence', () => {
  const readyArgs = { ...BASE, lastThoughtAt: BASE.now - 90_000 }

  it('error beats everything within the 60s window', () => {
    const pick = pickThought({
      ...readyArgs,
      recentErrorAt: BASE.now - 30_000,
      performance: 'rummage',
      sessionStartedAt: BASE.now - 40 * 60_000 // also "long session"
    })
    expect(pick).not.toBeNull()
    expect(pick!.text).toBe('man, this project is hard')
  })

  it('searching beats long-session once the error window has passed', () => {
    const pick = pickThought({
      ...readyArgs,
      recentErrorAt: BASE.now - 61_000,
      performance: 'rummage',
      sessionStartedAt: BASE.now - 40 * 60_000
    })
    expect(pick).not.toBeNull()
    expect(pick!.text).toBe('how should I do this?')
  })

  it('long-session beats idle when neither error nor searching apply', () => {
    const pick = pickThought({
      ...readyArgs,
      recentErrorAt: -Infinity,
      performance: 'type',
      sessionStartedAt: BASE.now - 40 * 60_000
    })
    expect(pick).not.toBeNull()
    expect(pick!.text).toBe('coffee would be nice')
  })

  it('falls back to idle when nothing else applies', () => {
    const pick = pickThought({
      ...readyArgs,
      recentErrorAt: -Infinity,
      performance: 'putter',
      sessionStartedAt: BASE.now - 5 * 60_000
    })
    expect(pick).not.toBeNull()
    expect(pick!.text).toBe('nice day out')
  })
})
