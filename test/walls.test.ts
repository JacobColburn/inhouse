import { describe, expect, it } from 'vitest'
import { BACK_WALL_H, LOW_WALL_H, wallHeightFraction } from '../src/renderer/src/scene/layout'

describe('wallHeightFraction', () => {
  const cases: Array<[
    mode: 'up' | 'cutaway' | 'down',
    kind: 'tall' | 'low',
    expected: number
  ]> = [
    ['up', 'tall', 1],
    ['up', 'low', 1],
    ['cutaway', 'tall', 1],
    ['cutaway', 'low', LOW_WALL_H / BACK_WALL_H],
    ['down', 'tall', 0.03],
    ['down', 'low', 0.03]
  ]

  it.each(cases)('mode=%s kind=%s -> %s', (mode, kind, expected) => {
    expect(wallHeightFraction(mode, kind)).toBeCloseTo(expected, 6)
  })

  it('cutaway low fraction stays below 1 and above 0', () => {
    const f = wallHeightFraction('cutaway', 'low')
    expect(f).toBeGreaterThan(0)
    expect(f).toBeLessThan(1)
  })
})
