import type { AgentEvent } from '@shared/events'
import type { RoomTraces } from '@shared/models'
import { booksTierFor, clutterTierFor, plantTierFor } from '@shared/models'
import { getDb } from './db'

interface TraceRow {
  agent_id: string
  files_read: number
  files_written: number
  commands_run: number
  errors: number
  active_ms: number
  days_active: number
  last_active_day: string
}

/**
 * Quiet visual accumulation: lifetime counters per agent, persisted, mapped
 * to prop tiers. Broadcasts are throttled to at most one per agent per 2s.
 */
export class TracesEngine {
  private lastEventTs = new Map<string, number>()
  private dirty = new Set<string>()
  private timer: NodeJS.Timeout | null = null

  constructor(private onTraces: (t: RoomTraces) => void) {}

  start(): void {
    this.timer = setInterval(() => this.flush(), 2000)
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  accumulate(e: AgentEvent): void {
    const db = getDb()
    db.prepare(
      'INSERT OR IGNORE INTO room_traces (agent_id) VALUES (?)'
    ).run(e.agentId)

    const day = new Date(e.ts).toISOString().slice(0, 10)
    const last = this.lastEventTs.get(e.agentId) ?? 0
    // Count time toward "active" only while events are flowing steadily.
    const activeDelta = last && e.ts - last < 5 * 60_000 ? Math.max(0, e.ts - last) : 0
    this.lastEventTs.set(e.agentId, e.ts)

    const inc = {
      files_read: e.kind === 'file_read' ? 1 : 0,
      files_written: e.kind === 'file_write' || e.kind === 'file_edit' ? 1 : 0,
      commands_run: e.kind === 'command_run' ? 1 : 0,
      errors: e.kind === 'error' ? 1 : 0
    }

    db.prepare(
      `UPDATE room_traces SET
         files_read = files_read + @files_read,
         files_written = files_written + @files_written,
         commands_run = commands_run + @commands_run,
         errors = errors + @errors,
         active_ms = active_ms + @active_ms,
         days_active = days_active + (CASE WHEN last_active_day != @day THEN 1 ELSE 0 END),
         last_active_day = @day
       WHERE agent_id = @agent_id`
    ).run({ ...inc, active_ms: activeDelta, day, agent_id: e.agentId })

    this.dirty.add(e.agentId)
  }

  read(agentId: string): RoomTraces | null {
    const row = getDb()
      .prepare('SELECT * FROM room_traces WHERE agent_id = ?')
      .get(agentId) as TraceRow | undefined
    return row ? toTraces(row) : null
  }

  readAll(): RoomTraces[] {
    const rows = getDb().prepare('SELECT * FROM room_traces').all() as TraceRow[]
    return rows.map(toTraces)
  }

  private flush(): void {
    for (const agentId of this.dirty) {
      const traces = this.read(agentId)
      if (traces) this.onTraces(traces)
    }
    this.dirty.clear()
  }
}

function toTraces(row: TraceRow): RoomTraces {
  const hoursActive = row.active_ms / 3_600_000
  return {
    agentId: row.agent_id,
    booksTier: booksTierFor(row.files_read),
    clutterTier: clutterTierFor(hoursActive),
    plantTier: plantTierFor(row.days_active),
    filesRead: row.files_read,
    filesWritten: row.files_written,
    commandsRun: row.commands_run,
    errors: row.errors,
    hoursActive,
    daysActive: row.days_active
  }
}
