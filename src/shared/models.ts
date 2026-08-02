import { z } from 'zod'

export const PersonaSchema = z.object({
  voice: z.string(),
  quirks: z.array(z.string())
})
export type Persona = z.infer<typeof PersonaSchema>

export type HomeDesign = 'home' | 'office'

export interface Home {
  id: number
  name: string
  design: HomeDesign
  /** Position around the cul-de-sac. */
  streetSlot: number
}

/** Rooms available in each home. */
export const ROOMS_PER_HOME = 3

export interface AgentView {
  id: string
  name: string
  /** Base color hex, e.g. '#e8a87c' */
  color: string
  projectDir: string
  model?: string
  /** Which home this agent lives in; null = unhoused (visible in Settings). */
  homeId: number | null
  roomSlot: number
  mood: number
  /** Number of currently-active sessions (0 = asleep/away). */
  activeSessions: number
  persona?: Persona
  /** Optional cosmetic head attachment; 'none' or unset = no accessory. */
  accessory?: string
}

export interface AgentPatch {
  name?: string
  color?: string
  persona?: Persona
  accessory?: string
}

export interface JournalEntry {
  id: string
  agentId: string
  sessionId: string
  ts: number
  title: string
  body: string
}

export type PinKind = 'idea' | 'todo' | 'proud' | 'photo'

export interface BoardPin {
  id: string
  /** null = house-scoped (common room) */
  agentId: string | null
  kind: PinKind
  text: string
  ts: number
}

export interface RoomTraces {
  agentId: string
  /** 0..3 — how full the bookshelf looks */
  booksTier: number
  /** 0..3 — desk clutter */
  clutterTier: number
  /** 0..3 — windowsill plant growth */
  plantTier: number
  filesRead: number
  filesWritten: number
  commandsRun: number
  errors: number
  hoursActive: number
  daysActive: number
}

export interface Letter {
  id: string
  ts: number
  /** Display name of the agent who "wrote" it. */
  from: string
  subject: string
  body: string
  read: boolean
}

export interface WorldSnapshot {
  homes: Home[]
  agents: AgentView[]
  traces: RoomTraces[]
}

export function defaultTraces(agentId: string): RoomTraces {
  return {
    agentId,
    booksTier: 0,
    clutterTier: 0,
    plantTier: 0,
    filesRead: 0,
    filesWritten: 0,
    commandsRun: 0,
    errors: 0,
    hoursActive: 0,
    daysActive: 0
  }
}

/** Books fill with files read; tiers at 25 / 150 / 600. */
export function booksTierFor(filesRead: number): number {
  if (filesRead >= 600) return 3
  if (filesRead >= 150) return 2
  if (filesRead >= 25) return 1
  return 0
}

/** Desk clutter builds with hours worked; tiers at 2h / 10h / 40h. */
export function clutterTierFor(hoursActive: number): number {
  if (hoursActive >= 40) return 3
  if (hoursActive >= 10) return 2
  if (hoursActive >= 2) return 1
  return 0
}

/** Plant grows with distinct days active; tiers at 2 / 7 / 21 days. */
export function plantTierFor(daysActive: number): number {
  if (daysActive >= 21) return 3
  if (daysActive >= 7) return 2
  if (daysActive >= 2) return 1
  return 0
}
