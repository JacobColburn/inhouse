import { describe, expect, it } from 'vitest'
import { createBrain, stepBrain, type Brain } from '../src/renderer/src/behavior/agentFsm'
import { ActivityBucket } from '../src/renderer/src/behavior/coalescer'
import { anchorsForSlot } from '../src/renderer/src/scene/layout'

const ANCHORS = anchorsForSlot(0)
import type { AgentEvent, EventKind } from '../src/shared/events'

let seq = 0
function ev(kind: EventKind, extra: Partial<AgentEvent> = {}): AgentEvent {
  return {
    id: `t-${seq++}`,
    ts: 1000 + seq,
    source: 'dev',
    agentId: 'a1',
    sessionId: 's1',
    projectDir: 'D:/proj',
    kind,
    ...extra
  }
}

interface World {
  brain: Brain
  bucket: ActivityBucket
  now: number
}

function mkWorld(): World {
  return { brain: createBrain('a1', ANCHORS, 0), bucket: new ActivityBucket(), now: 0 }
}

/** Step the brain forward in 50ms ticks. */
function advance(w: World, ms: number, sessionActive = true): void {
  const step = 50
  const end = w.now + ms
  while (w.now < end) {
    w.now += step
    stepBrain(w.brain, {
      now: w.now,
      dt: step / 1000,
      bucket: w.bucket,
      anchors: ANCHORS,
      sessionActive
    })
  }
}

describe('agent FSM', () => {
  it('starts asleep and wakes when a session is active', () => {
    const w = mkWorld()
    expect(w.brain.phase).toBe('sleeping')
    advance(w, 100)
    expect(w.brain.phase).toBe('waking')
    advance(w, 2500)
    expect(['idle', 'walking', 'performing']).toContain(w.brain.phase)
  })

  it('turns a 50-read burst into ONE walk to the bookshelf', () => {
    const w = mkWorld()
    advance(w, 100) // begin waking
    // events arrive while still waking, so the first idle pull finds them
    for (let i = 0; i < 50; i++) w.bucket.add(ev('file_read', { filePath: `f${i}.ts` }))
    advance(w, 2500) // finish waking, idle expires, pulls summary once
    expect(w.brain.phase).toBe('walking')
    expect(w.brain.target?.anchor).toBe('bookshelf')
    advance(w, 4000) // walk across the room
    expect(w.brain.phase).toBe('performing')
    expect(w.brain.performance).toBe('read')
    expect(w.brain.currentAnchor).toBe('bookshelf')
    // burst was fully consumed by one pull — nothing queued behind it
    expect(w.bucket.hasActivity()).toBe(false)
  })

  it('extends a typing performance instead of re-walking when writes continue', () => {
    const w = mkWorld()
    advance(w, 100)
    for (let i = 0; i < 12; i++) w.bucket.add(ev('file_edit', { filePath: 'x.ts' }))
    advance(w, 8000) // wake -> idle -> walk to desk -> typing
    expect(w.brain.phase).toBe('performing')
    expect(w.brain.performance).toBe('type')
    const posAtDesk = { ...w.brain.pos }
    // more edits arrive while typing
    for (let i = 0; i < 5; i++) w.bucket.add(ev('file_edit', { filePath: 'y.ts' }))
    advance(w, 7000) // performance expires, pulls, should extend in place
    expect(w.brain.phase).toBe('performing')
    expect(w.brain.performance).toBe('type')
    expect(w.brain.pos).toEqual(posAtDesk)
  })

  it('interrupts with frustration when an error lands mid-performance', () => {
    const w = mkWorld()
    advance(w, 100)
    for (let i = 0; i < 10; i++) w.bucket.add(ev('file_read'))
    advance(w, 6000) // wake -> idle -> walk -> reading at the bookshelf
    expect(w.brain.performance).toBe('read')
    w.bucket.add(ev('error', { isError: true }))
    advance(w, 200)
    expect(w.brain.performance).toBe('frustrated')
    expect(w.brain.bubble).toBe('!')
    advance(w, 3000) // frustration passes
    expect(w.brain.performance).not.toBe('frustrated')
  })

  it('goes to bed after long quiet with no active session', () => {
    const w = mkWorld()
    advance(w, 100)
    for (let i = 0; i < 3; i++) w.bucket.add(ev('file_read'))
    advance(w, 8000)
    // long silence, session over
    advance(w, 6 * 60 * 1000, false)
    expect(w.brain.phase).toBe('sleeping')
    expect(w.brain.bubble).toBe('Zzz')
  })
})
