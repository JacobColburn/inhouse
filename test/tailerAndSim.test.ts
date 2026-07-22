import { afterEach, describe, expect, it } from 'vitest'
import { mkdtempSync, promises as fs } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import type { AgentEvent } from '../src/shared/events'
import { SimPlayer } from '../src/main/sim/simPlayer'

const cleanups: (() => Promise<void> | void)[] = []
afterEach(async () => {
  while (cleanups.length) await cleanups.pop()!()
})

function wait(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

describe('SimPlayer', () => {
  it('plays the bundled demo script through the emit callback', async () => {
    const events: AgentEvent[] = []
    const sim = new SimPlayer((e) => events.push(e))
    cleanups.push(() => sim.stop())

    // compress the real demo script to near-zero delays for the test
    const raw = JSON.parse(
      await fs.readFile(join(__dirname, '..', 'sim-scripts', 'demo-session.json'), 'utf8')
    ) as { delayMs: number }[]
    const fast = raw.map((s) => ({ ...s, delayMs: 1 }))
    const dir = mkdtempSync(join(tmpdir(), 'termispoof-sim-'))
    cleanups.push(() => fs.rm(dir, { recursive: true, force: true }))
    const scriptPath = join(dir, 'fast.json')
    await fs.writeFile(scriptPath, JSON.stringify(fast))

    const result = await sim.play(scriptPath)
    expect(result.ok).toBe(true)
    await wait(300)
    expect(events.length).toBe(raw.length)
    expect(events[0].kind).toBe('session_start')
    expect(events[0].source).toBe('sim')
    expect(new Set(events.map((e) => e.agentId)).size).toBe(2)
  })

  it('rejects malformed scripts without emitting', async () => {
    const events: AgentEvent[] = []
    const sim = new SimPlayer((e) => events.push(e))
    const dir = mkdtempSync(join(tmpdir(), 'termispoof-sim-'))
    cleanups.push(() => fs.rm(dir, { recursive: true, force: true }))
    const bad = join(dir, 'bad.json')
    await fs.writeFile(bad, '{"nope": true}')
    const result = await sim.play(bad)
    expect(result.ok).toBe(false)
    expect(events).toHaveLength(0)
  })
})

describe('TranscriptTailer (integration)', () => {
  it('emits events for lines appended after startup and skips old content', async () => {
    const home = mkdtempSync(join(tmpdir(), 'termispoof-home-'))
    cleanups.push(() => fs.rm(home, { recursive: true, force: true }))
    const projectsDir = join(home, '.claude', 'projects', 'D--Dev-sample')
    await fs.mkdir(projectsDir, { recursive: true })

    const mkLine = (n: number): string =>
      JSON.stringify({
        type: 'assistant',
        uuid: `u-${n}`,
        sessionId: 'sess-1',
        cwd: 'D:\\Dev\\sample',
        timestamp: new Date().toISOString(),
        message: {
          model: 'claude-fable-5',
          content: [
            { type: 'tool_use', id: `tu-${n}`, name: 'Read', input: { file_path: `f${n}.ts` } }
          ]
        }
      }) + '\n'

    // a pre-existing "old" transcript that must NOT be replayed
    const oldFile = join(projectsDir, 'old-session.jsonl')
    await fs.writeFile(oldFile, mkLine(1) + mkLine(2))
    const oldTime = new Date(Date.now() - 10 * 60 * 1000)
    await fs.utimes(oldFile, oldTime, oldTime)

    const events: AgentEvent[] = []
    const { TranscriptTailer } = await import('../src/main/ingest/transcriptTailer')
    // freshWindowMs 0: pre-existing files are always history in this test
    const tailer = new TranscriptTailer((e) => events.push(e), { freshWindowMs: 0 })
    // point the tailer at our fake home
    Object.defineProperty(tailer, 'root', { get: () => join(home, '.claude', 'projects') })
    cleanups.push(() => tailer.stop())

    await tailer.start()
    await wait(600) // initial scan settles
    expect(events).toHaveLength(0) // old content skipped

    // append to the old file -> only the new line is emitted
    await fs.appendFile(oldFile, mkLine(3))
    await wait(900)
    expect(events).toHaveLength(1)
    expect(events[0].filePath).toBe('f3.ts')
    expect(events[0].kind).toBe('file_read')

    // a brand-new session file -> read from the beginning
    const newFile = join(projectsDir, 'new-session.jsonl')
    await fs.writeFile(newFile, mkLine(4))
    await wait(900)
    expect(events.map((e) => e.filePath)).toContain('f4.ts')
  })
})
