import { describe, expect, it } from 'vitest'
import { ActivityBucket, basename } from '../src/renderer/src/behavior/coalescer'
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

describe('basename', () => {
  it('handles windows and posix paths', () => {
    expect(basename('D:\\proj\\src\\parser.ts')).toBe('parser.ts')
    expect(basename('/home/x/lib/util.py')).toBe('util.py')
    expect(basename('plain.txt')).toBe('plain.txt')
  })
})

describe('ActivityBucket', () => {
  it('coalesces a read burst into one summary', () => {
    const b = new ActivityBucket()
    for (let i = 0; i < 50; i++) b.add(ev('file_read', { filePath: `f${i}.ts` }))
    const s = b.pull()
    expect(s.total).toBe(50)
    expect(s.dominant).toBe('file_read')
    expect(s.lastFile).toBe('f49.ts')
    // bucket resets after pull
    expect(b.hasActivity()).toBe(false)
    expect(b.pull().dominant).toBeNull()
  })

  it('weights writes above reads when picking dominant', () => {
    const b = new ActivityBucket()
    for (let i = 0; i < 5; i++) b.add(ev('file_read'))
    for (let i = 0; i < 3; i++) b.add(ev('file_edit'))
    expect(b.pull().dominant).toBe('file_edit') // 3*3 > 5*1
  })

  it('keeps errors sticky until consumed', () => {
    const b = new ActivityBucket()
    b.add(ev('file_read'))
    b.add(ev('error', { isError: true }))
    expect(b.hasStickyError()).toBe(true)
    b.consumeError()
    expect(b.hasStickyError()).toBe(false)
    // error already consumed: pull should not re-report it
    expect(b.pull().hadError).toBe(false)
  })

  it('reports error through pull when not consumed early', () => {
    const b = new ActivityBucket()
    b.add(ev('error'))
    const s = b.pull()
    expect(s.hadError).toBe(true)
    expect(b.hasStickyError()).toBe(false)
  })

  it('carries session lifecycle flags', () => {
    const b = new ActivityBucket()
    b.add(ev('session_start'))
    b.add(ev('session_end'))
    b.add(ev('permission_wait'))
    const s = b.pull()
    expect(s.sessionStarted).toBe(true)
    expect(s.sessionEnded).toBe(true)
    expect(s.permissionWait).toBe(true)
    // lifecycle flags never become the dominant activity
    expect(s.dominant).toBeNull()
  })
})
