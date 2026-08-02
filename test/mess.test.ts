import { describe, expect, it } from 'vitest'
import { stepMess, type MessState, type StepMessArgs } from '../src/renderer/src/behavior/mess'

function seededRand(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

const emptyState = (): MessState => ({ items: [], lastMessAt: 0 })

const BASE: StepMessArgs = {
  now: 10_000_000,
  phase: 'performing',
  performance: 'type',
  sessionActive: true,
  rand: () => 0
}

describe('stepMess — cooldown', () => {
  it('stays quiet right up to the cooldown boundary (rand=0 -> 60s floor)', () => {
    const state = emptyState()
    state.lastMessAt = BASE.now - 59_999
    expect(stepMess(state, BASE)).toEqual({})
  })

  it('spawns once elapsed time reaches the cooldown', () => {
    const state = emptyState()
    state.lastMessAt = BASE.now - 60_000
    const result = stepMess(state, BASE)
    expect(result.spawn).toBeDefined()
  })

  it('is quiet anywhere inside a longer cooldown window', () => {
    const state = emptyState()
    state.lastMessAt = BASE.now - 90_000
    expect(stepMess(state, { ...BASE, rand: () => 1 })).toEqual({}) // cooldown pegged to 150s ceiling
  })
})

describe('stepMess — cap', () => {
  it('spawns silently stop once the cap is reached', () => {
    const state: MessState = {
      items: Array.from({ length: 4 }, (_, i) => ({
        id: `x${i}`,
        kind: 'can',
        spawnedAt: 0,
        jitter: { x: 0, z: 0 }
      })),
      lastMessAt: BASE.now - 200_000
    }
    expect(stepMess(state, BASE)).toEqual({})
  })

  it('spawns normally below the cap', () => {
    const state: MessState = {
      items: Array.from({ length: 3 }, (_, i) => ({
        id: `x${i}`,
        kind: 'can',
        spawnedAt: 0,
        jitter: { x: 0, z: 0 }
      })),
      lastMessAt: BASE.now - 200_000
    }
    expect(stepMess(state, BASE).spawn).toBeDefined()
  })
})

describe('stepMess — kinds and miss ratio', () => {
  it('hacking spawns a can, never a throw gesture', () => {
    const state = emptyState()
    state.lastMessAt = BASE.now - 200_000
    const result = stepMess(state, { ...BASE, performance: 'hack' })
    expect(result.spawn?.kind).toBe('can')
    expect(result.throwGesture).toBeUndefined()
  })

  it('typing always requests a throw gesture', () => {
    const state = emptyState()
    state.lastMessAt = BASE.now - 200_000
    const result = stepMess(state, { ...BASE, rand: () => 0.9 })
    expect(result.throwGesture).toBe(true)
  })

  it('miss ratio settles near 35% over many seeded trials', () => {
    const rand = seededRand(42)
    let misses = 0
    let total = 0
    for (let i = 0; i < 4000; i++) {
      const state = emptyState()
      state.lastMessAt = BASE.now - 200_000 // cooldown never gates this
      const result = stepMess(state, { ...BASE, rand })
      if (result.spawn) {
        total++
        if (result.spawn.kind === 'paperFloor') misses++
      }
    }
    expect(total).toBeGreaterThan(0)
    const ratio = misses / total
    expect(ratio).toBeGreaterThan(0.3)
    expect(ratio).toBeLessThan(0.4)
  })

  it('is deterministic given the same seed', () => {
    const state1 = emptyState()
    state1.lastMessAt = BASE.now - 200_000
    const result1 = stepMess(state1, { ...BASE, rand: seededRand(7) })

    const state2 = emptyState()
    state2.lastMessAt = BASE.now - 200_000
    const result2 = stepMess(state2, { ...BASE, rand: seededRand(7) })

    expect(result1).toEqual(result2)
  })
})

describe('stepMess — clear on sleep', () => {
  it('requests a clear whenever phase is sleeping', () => {
    const state = emptyState()
    expect(stepMess(state, { ...BASE, phase: 'sleeping' })).toEqual({ clear: true })
  })
})

describe('stepMess — no spawns outside type/hack', () => {
  it('does not spawn while idle', () => {
    const state = emptyState()
    state.lastMessAt = BASE.now - 200_000
    expect(stepMess(state, { ...BASE, phase: 'idle', performance: undefined })).toEqual({})
  })

  it('does not spawn while performing something other than type/hack', () => {
    const state = emptyState()
    state.lastMessAt = BASE.now - 200_000
    expect(stepMess(state, { ...BASE, performance: 'read' })).toEqual({})
  })

  it('does not spawn while the session is inactive', () => {
    const state = emptyState()
    state.lastMessAt = BASE.now - 200_000
    expect(stepMess(state, { ...BASE, sessionActive: false })).toEqual({})
  })
})
