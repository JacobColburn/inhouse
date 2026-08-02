import type { AgentEvent } from '@shared/events'
import type { AgentPatch, AgentView, Persona } from '@shared/models'
import { PersonaSchema } from '@shared/models'
import { getDb } from './db'

const PALETTE = ['#e8a87c', '#7fb3d5', '#a3c9a8', '#c9a0dc', '#e5c07b', '#d58a8a']

interface AgentRow {
  id: string
  project_dir: string
  name: string
  color: string
  persona: string | null
  home_id: number | null
  room_slot: number
  created_at: number
  last_seen_at: number
  accessory: string | null
}

function toView(row: AgentRow, activeSessions: number, model?: string): AgentView {
  let persona: Persona | undefined
  if (row.persona) {
    const parsed = PersonaSchema.safeParse(JSON.parse(row.persona))
    if (parsed.success) persona = parsed.data
  }
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    projectDir: row.project_dir,
    model,
    homeId: row.home_id,
    roomSlot: row.room_slot,
    mood: 0,
    activeSessions,
    persona,
    accessory: row.accessory ?? undefined
  }
}

function colorFor(seed: string): string {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return PALETTE[h % PALETTE.length]
}

function nameFor(projectDir: string): string {
  const parts = projectDir.replace(/[\\/]+$/, '').split(/[\\/]/)
  return parts[parts.length - 1] || 'Agent'
}

export class AgentRegistry {
  constructor(
    private onUpsert: (agent: AgentView) => void,
    /** Finds the first free room on the street for auto move-in. */
    private findVacancy?: () => { homeId: number; slot: number } | null
  ) {}

  /** Ensure the event's agent exists; returns true if it was newly created. */
  ensure(e: AgentEvent): boolean {
    const db = getDb()
    const existing = db.prepare('SELECT * FROM agents WHERE id = ?').get(e.agentId) as
      | AgentRow
      | undefined
    if (existing) {
      db.prepare('UPDATE agents SET last_seen_at = ? WHERE id = ?').run(e.ts, e.agentId)
      return false
    }
    // new agents move into the first free room on the street; if the whole
    // street is full they stay unhoused until the user makes space
    const vacancy = this.findVacancy?.() ?? null
    const row: AgentRow = {
      id: e.agentId,
      project_dir: e.projectDir,
      name: nameFor(e.projectDir),
      color: colorFor(e.agentId),
      persona: null,
      home_id: vacancy?.homeId ?? null,
      room_slot: vacancy?.slot ?? -1,
      created_at: e.ts,
      last_seen_at: e.ts,
      accessory: null
    }
    db.prepare(
      `INSERT INTO agents (id, project_dir, name, color, persona, home_id, room_slot, created_at, last_seen_at)
       VALUES (@id, @project_dir, @name, @color, @persona, @home_id, @room_slot, @created_at, @last_seen_at)`
    ).run(row)
    this.onUpsert(toView(row, 0, e.model))
    return true
  }

  rename(agentId: string, name: string): void {
    const db = getDb()
    db.prepare('UPDATE agents SET name = ? WHERE id = ?').run(name.slice(0, 24), agentId)
    const row = db.prepare('SELECT * FROM agents WHERE id = ?').get(agentId) as AgentRow | undefined
    if (row) this.onUpsert(toView(row, 0))
  }

  setPersona(agentId: string, persona: Persona): void {
    const db = getDb()
    db.prepare('UPDATE agents SET persona = ? WHERE id = ?').run(JSON.stringify(persona), agentId)
  }

  /** Patch name/color/persona/accessory; broadcasts the merged agent on success. */
  update(agentId: string, patch: AgentPatch): void {
    const db = getDb()
    if (patch.name !== undefined) {
      db.prepare('UPDATE agents SET name = ? WHERE id = ?').run(patch.name.slice(0, 24), agentId)
    }
    if (patch.color !== undefined) {
      db.prepare('UPDATE agents SET color = ? WHERE id = ?').run(patch.color, agentId)
    }
    if (patch.persona !== undefined) {
      db.prepare('UPDATE agents SET persona = ? WHERE id = ?').run(
        JSON.stringify(patch.persona),
        agentId
      )
    }
    if (patch.accessory !== undefined) {
      db.prepare('UPDATE agents SET accessory = ? WHERE id = ?').run(patch.accessory, agentId)
    }
    const row = db.prepare('SELECT * FROM agents WHERE id = ?').get(agentId) as
      | AgentRow
      | undefined
    if (row) this.onUpsert(toView(row, 0))
  }

  get(agentId: string): AgentView | null {
    const row = getDb().prepare('SELECT * FROM agents WHERE id = ?').get(agentId) as
      | AgentRow
      | undefined
    return row ? toView(row, 0) : null
  }

  all(): AgentView[] {
    const rows = getDb().prepare('SELECT * FROM agents ORDER BY created_at').all() as AgentRow[]
    return rows.map((r) => toView(r, 0))
  }
}
