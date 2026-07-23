import type { AgentEvent, EventKind } from '@shared/events'

/**
 * Real agents emit events far faster than animations can play. Events pour
 * into a per-agent bucket; the FSM pulls a summary only when it is ready to
 * start a new performance. Latest-wins-with-memory, never a queue.
 */
export interface ActivitySummary {
  total: number
  counts: Partial<Record<EventKind, number>>
  /** The activity the character should act out next, or null if nothing happened. */
  dominant: EventKind | null
  lastFile?: string
  lastCommand?: string
  hadError: boolean
  sessionStarted: boolean
  sessionEnded: boolean
  permissionWait: boolean
}

/** Relative importance when choosing the dominant activity of a window. */
const WEIGHTS: Partial<Record<EventKind, number>> = {
  gift: 6, // a gift interrupts everything, as it should
  file_write: 3,
  file_edit: 3,
  command_run: 2,
  file_read: 1,
  search: 1,
  web_fetch: 1,
  tool_other: 0.5
}

const FLAG_KINDS: ReadonlySet<EventKind> = new Set([
  'session_start',
  'session_end',
  'error',
  'permission_wait'
])

export function basename(p: string): string {
  const parts = p.split(/[\\/]/)
  return parts[parts.length - 1] || p
}

export class ActivityBucket {
  private counts: Partial<Record<EventKind, number>> = {}
  private total = 0
  private lastFile?: string
  private lastCommand?: string
  private error = false
  private started = false
  private ended = false
  private permission = false

  add(e: AgentEvent): void {
    this.total++
    if (e.kind === 'error' || e.isError) this.error = true
    if (e.kind === 'session_start') this.started = true
    if (e.kind === 'session_end') this.ended = true
    if (e.kind === 'permission_wait') this.permission = true
    if (!FLAG_KINDS.has(e.kind)) {
      this.counts[e.kind] = (this.counts[e.kind] ?? 0) + 1
    }
    if (e.filePath) this.lastFile = basename(e.filePath)
    if (e.command) this.lastCommand = e.command.slice(0, 60)
  }

  /** True if a pull right now would return anything actionable. */
  hasActivity(): boolean {
    return this.total > 0
  }

  /** Errors interrupt; the FSM checks this without waiting for its next pull. */
  hasStickyError(): boolean {
    return this.error
  }

  /** Consume only the error flag (used when frustration interrupts mid-performance). */
  consumeError(): void {
    this.error = false
  }

  pull(): ActivitySummary {
    let dominant: EventKind | null = null
    let best = 0
    for (const [kind, count] of Object.entries(this.counts) as [EventKind, number][]) {
      const score = count * (WEIGHTS[kind] ?? 0.5)
      if (score > best) {
        best = score
        dominant = kind
      }
    }
    const summary: ActivitySummary = {
      total: this.total,
      counts: this.counts,
      dominant,
      lastFile: this.lastFile,
      lastCommand: this.lastCommand,
      hadError: this.error,
      sessionStarted: this.started,
      sessionEnded: this.ended,
      permissionWait: this.permission
    }
    this.counts = {}
    this.total = 0
    this.error = false
    this.started = false
    this.ended = false
    this.permission = false
    this.lastFile = undefined
    this.lastCommand = undefined
    return summary
  }
}

/** Per-agent buckets, kept outside React state (read at 60fps by the FSM). */
const buckets = new Map<string, ActivityBucket>()

export function bucketFor(agentId: string): ActivityBucket {
  let b = buckets.get(agentId)
  if (!b) {
    b = new ActivityBucket()
    buckets.set(agentId, b)
  }
  return b
}
