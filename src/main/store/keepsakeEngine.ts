import type { Keepsake } from '@shared/keepsakes'
import { EARNED_KEEPSAKES, giftNote } from '@shared/keepsakes'
import type { RoomTraces } from '@shared/models'
import { getDb } from './db'

/**
 * Awards earned keepsakes when lifetime traces cross their thresholds, and
 * records gifts. Quiet by design: a new keepsake just appears in the room
 * (the renderer gives it a single soft sparkle).
 */
export class KeepsakeEngine {
  constructor(private onKeepsake: (k: Keepsake) => void) {}

  /** Re-check earnables for one agent. Cheap; call after traces/journal updates. */
  evaluate(agentId: string, traces: RoomTraces): void {
    const db = getDb()
    const journalCount = (
      db
        .prepare('SELECT COUNT(*) as n FROM journal_entries WHERE agent_id = ?')
        .get(agentId) as { n: number }
    ).n
    const owned = new Set(
      (db.prepare('SELECT kind FROM keepsakes WHERE agent_id = ?').all(agentId) as {
        kind: string
      }[]).map((r) => r.kind)
    )
    for (const def of EARNED_KEEPSAKES) {
      if (owned.has(def.kind)) continue
      if (!def.earned({ traces, journalCount })) continue
      this.insert(agentId, def.kind, def.note)
    }
  }

  /** Record a user gift; returns the created keepsake (or null if duplicate). */
  gift(agentId: string, item: string): Keepsake | null {
    const kind = `gift:${item}`
    const exists = getDb()
      .prepare('SELECT 1 FROM keepsakes WHERE agent_id = ? AND kind = ?')
      .get(agentId, kind)
    if (exists) return null
    return this.insert(agentId, kind, giftNote(item))
  }

  list(agentId: string): Keepsake[] {
    return getDb()
      .prepare(
        'SELECT id, agent_id as agentId, kind, ts, note FROM keepsakes WHERE agent_id = ? ORDER BY ts'
      )
      .all(agentId) as Keepsake[]
  }

  /** Unmentioned keepsake notes for the narrator; marks them mentioned. */
  takeUnmentioned(agentId: string): string[] {
    const db = getDb()
    const rows = db
      .prepare('SELECT id, note FROM keepsakes WHERE agent_id = ? AND mentioned = 0')
      .all(agentId) as { id: number; note: string }[]
    if (rows.length > 0) {
      db.prepare(
        `UPDATE keepsakes SET mentioned = 1 WHERE id IN (${rows.map(() => '?').join(',')})`
      ).run(...rows.map((r) => r.id))
    }
    return rows.map((r) => r.note)
  }

  private insert(agentId: string, kind: string, note: string): Keepsake {
    const ts = Date.now()
    const result = getDb()
      .prepare('INSERT INTO keepsakes (agent_id, kind, ts, note) VALUES (?, ?, ?, ?)')
      .run(agentId, kind, ts, note)
    const keepsake: Keepsake = {
      id: String(result.lastInsertRowid),
      agentId,
      kind,
      ts,
      note
    }
    this.onKeepsake(keepsake)
    return keepsake
  }
}
