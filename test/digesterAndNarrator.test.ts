import { describe, expect, it } from 'vitest'
import { SessionDigester } from '../src/main/persona/digester'
import { extractNarration } from '../src/main/persona/narrator'
import type { AgentEvent, EventKind } from '../src/shared/events'

let seq = 0
function ev(kind: EventKind, ts: number, extra: Partial<AgentEvent> = {}): AgentEvent {
  return {
    id: `t-${seq++}`,
    ts,
    source: 'transcript',
    agentId: 'a1',
    sessionId: 's1',
    projectDir: 'D:/proj',
    kind,
    ...extra
  }
}

describe('SessionDigester', () => {
  it('rolls a session into a truthful digest', () => {
    const d = new SessionDigester()
    const t0 = 1_000_000
    d.accumulate(ev('file_read', t0, { filePath: 'D:/proj/a.ts' }))
    d.accumulate(ev('file_read', t0 + 1000, { filePath: 'D:/proj/a.ts' })) // dup collapsed
    d.accumulate(ev('error', t0 + 2000))
    d.accumulate(ev('file_edit', t0 + 3000, { filePath: 'D:/proj/b.ts' }))
    d.accumulate(ev('command_run', t0 + 4000, { command: 'npm test' }))

    const idle = d.takeIdleSessions(t0 + 4000 + 16 * 60_000, 15 * 60_000)
    expect(idle).toHaveLength(1)
    const digest = idle[0]
    expect(digest.filesRead).toEqual(['a.ts'])
    expect(digest.filesTouched).toEqual(['b.ts'])
    expect(digest.commands).toEqual(['npm test'])
    expect(digest.errors).toBe(1)
    expect(digest.recoveredAfterError).toBe(true)
    // taken sessions are no longer tracked
    expect(d.takeIdleSessions(Number.MAX_SAFE_INTEGER, 0)).toHaveLength(0)
  })

  it('does not consider active sessions idle', () => {
    const d = new SessionDigester()
    d.accumulate(ev('file_read', 5_000))
    expect(d.takeIdleSessions(10_000, 15 * 60_000)).toHaveLength(0)
  })

  it('judges substance for narration', () => {
    const thin = new SessionDigester()
    thin.accumulate(ev('file_read', 0, { filePath: 'a.ts' }))
    const [thinDigest] = thin.takeIdleSessions(Number.MAX_SAFE_INTEGER, 0)
    expect(SessionDigester.worthNarrating(thinDigest)).toBe(false)
  })
})

describe('extractNarration', () => {
  const inner = {
    journalEntry: { title: 'A good day', body: 'Fixed b.ts after a scare with npm test.' },
    pins: [{ kind: 'proud', text: 'b.ts finally behaves' }]
  }

  it('parses a clean claude -p json envelope', () => {
    const raw = JSON.stringify({ type: 'result', result: JSON.stringify(inner) })
    const n = extractNarration(raw)
    expect(n?.journalEntry.title).toBe('A good day')
    expect(n?.pins?.[0].kind).toBe('proud')
  })

  it('tolerates code fences and prose around the JSON', () => {
    const chatty = 'Here you go!\n```json\n' + JSON.stringify(inner) + '\n```\nHope that works.'
    const raw = JSON.stringify({ type: 'result', result: chatty })
    expect(extractNarration(raw)?.journalEntry.title).toBe('A good day')
  })

  it('returns null for garbage instead of throwing', () => {
    expect(extractNarration('total nonsense')).toBeNull()
    expect(extractNarration(JSON.stringify({ result: 'no json here' }))).toBeNull()
  })
})

describe('extractLetter', () => {
  it('parses a letter envelope and rejects garbage', async () => {
    const { extractLetter } = await import('../src/main/persona/mailman')
    const inner = { subject: 'Hello from the house', body: 'We fixed the parser today.' }
    const raw = JSON.stringify({ type: 'result', result: JSON.stringify(inner) })
    expect(extractLetter(raw)?.subject).toBe('Hello from the house')
    expect(extractLetter('nope')).toBeNull()
  })
})
