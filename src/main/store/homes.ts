import type { Home, HomeDesign } from '@shared/models'
import { ROOMS_PER_HOME } from '@shared/models'
import { getDb } from './db'

/**
 * The street: homes on the cul-de-sac and who lives where. Agents keep their
 * identity regardless of address; moving is just (home_id, room_slot).
 */

interface HomeRow {
  id: number
  name: string
  design: string
  street_slot: number
}

function toHome(r: HomeRow): Home {
  return {
    id: r.id,
    name: r.name,
    design: (r.design === 'office' ? 'office' : 'home') as HomeDesign,
    streetSlot: r.street_slot
  }
}

export class HomeService {
  constructor(private onChanged: () => void) {}

  list(): Home[] {
    const rows = getDb()
      .prepare('SELECT id, name, design, street_slot FROM homes ORDER BY street_slot')
      .all() as HomeRow[]
    return rows.map(toHome)
  }

  create(name: string, design: HomeDesign = 'home'): Home {
    const db = getDb()
    const slot = (
      db.prepare('SELECT COALESCE(MAX(street_slot), -1) + 1 AS s FROM homes').get() as {
        s: number
      }
    ).s
    const result = db
      .prepare('INSERT INTO homes (name, design, street_slot, created_at) VALUES (?, ?, ?, ?)')
      .run(name.slice(0, 30) || 'New House', design, slot, Date.now())
    this.onChanged()
    return {
      id: Number(result.lastInsertRowid),
      name: name.slice(0, 30) || 'New House',
      design,
      streetSlot: slot
    }
  }

  rename(homeId: number, name: string): void {
    getDb().prepare('UPDATE homes SET name = ? WHERE id = ?').run(name.slice(0, 30), homeId)
    this.onChanged()
  }

  setDesign(homeId: number, design: HomeDesign): void {
    getDb().prepare('UPDATE homes SET design = ? WHERE id = ?').run(design, homeId)
    this.onChanged()
  }

  /** Free room slots in a home. */
  freeSlots(homeId: number): number[] {
    const taken = new Set(
      (getDb()
        .prepare('SELECT room_slot FROM agents WHERE home_id = ? AND room_slot >= 0')
        .all(homeId) as { room_slot: number }[]).map((r) => r.room_slot)
    )
    const free: number[] = []
    for (let i = 0; i < ROOMS_PER_HOME; i++) if (!taken.has(i)) free.push(i)
    return free
  }

  /** First home with a free room, or null if the whole street is full. */
  firstVacancy(): { homeId: number; slot: number } | null {
    for (const home of this.list()) {
      const free = this.freeSlots(home.id)
      if (free.length > 0) return { homeId: home.id, slot: free[0] }
    }
    return null
  }

  /**
   * Move an agent into a home (first free room, or a specific one), or out
   * entirely (homeId null -> unhoused). Returns false if the room is taken.
   */
  moveAgent(agentId: string, homeId: number | null, roomSlot?: number): boolean {
    const db = getDb()
    if (homeId === null) {
      db.prepare('UPDATE agents SET home_id = NULL, room_slot = -1 WHERE id = ?').run(agentId)
      this.onChanged()
      return true
    }
    const free = this.freeSlots(homeId)
    const slot = roomSlot ?? free[0]
    if (slot === undefined || (!free.includes(slot) && roomSlot !== undefined)) return false
    db.prepare('UPDATE agents SET home_id = ?, room_slot = ? WHERE id = ?').run(
      homeId,
      slot,
      agentId
    )
    this.onChanged()
    return true
  }
}
