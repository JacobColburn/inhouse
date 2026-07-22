import { promises as fs } from 'fs'
import type { AgentEvent } from '@shared/events'
import { AgentEventSchema } from '@shared/events'
import { z } from 'zod'

/**
 * Dev/demo mode: plays a scripted event sequence through the exact same
 * main -> preload -> renderer path that real ingestion uses.
 *
 * Script format: an array of steps. Each step omits id/ts/source (filled at
 * play time) and adds `delayMs` — the wait before the step fires.
 */
const SimStep = AgentEventSchema.omit({ id: true, ts: true, source: true }).extend({
  delayMs: z.number().min(0)
})
const SimScript = z.array(SimStep)

export class SimPlayer {
  private timer: NodeJS.Timeout | null = null
  private steps: z.infer<typeof SimStep>[] = []
  private index = 0
  private seq = 0

  constructor(private emit: (e: AgentEvent) => void) {}

  async play(scriptPath: string): Promise<{ ok: boolean; error?: string }> {
    this.stop()
    try {
      const raw = await fs.readFile(scriptPath, 'utf8')
      this.steps = SimScript.parse(JSON.parse(raw))
    } catch (err) {
      return { ok: false, error: String(err) }
    }
    this.index = 0
    this.scheduleNext()
    return { ok: true }
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    this.steps = []
    this.index = 0
  }

  get playing(): boolean {
    return this.timer !== null
  }

  private scheduleNext(): void {
    if (this.index >= this.steps.length) {
      this.timer = null
      return
    }
    const step = this.steps[this.index++]
    this.timer = setTimeout(() => {
      const { delayMs: _delay, ...rest } = step
      this.emit({
        ...rest,
        id: `sim-${this.seq++}`,
        ts: Date.now(),
        source: 'sim'
      })
      this.scheduleNext()
    }, step.delayMs)
  }
}
