import { create } from 'zustand'
import type { AgentView, RoomTraces } from '@shared/models'
import type { Keepsake } from '@shared/keepsakes'
import { MAX_RESIDENTS } from '@renderer/scene/layout'

export interface FeedItem {
  id: number
  ts: number
  agentId: string
  agentName: string
  color: string
  text: string
}

const FEED_MAX = 60

export interface OverlayState {
  type: 'journal' | 'board' | 'mail'
  /** Owning agent for journal/board; unused ('') for mail. */
  agentId: string
}

interface WorldState {
  agents: Record<string, AgentView>
  traces: Record<string, RoomTraces>
  feed: FeedItem[]
  focusSlot: number | null
  /** pins on each agent's board (drives the 3D prop) */
  pinCounts: Record<string, number>
  /** journal entry count per agent */
  journalCounts: Record<string, number>
  /** true = a new entry exists the user hasn't opened yet (journal glows) */
  journalGlow: Record<string, boolean>
  /** unread letters in the mailbox (flag up when > 0) */
  mailUnread: number
  /** keepsakes per agent, rendered on each room's picture rail */
  keepsakes: Record<string, Keepsake[]>
  overlay: OverlayState | null
  upsertAgent: (agent: AgentView) => void
  patchAgent: (id: string, patch: Partial<AgentView>) => void
  setTraces: (traces: RoomTraces) => void
  pushFeed: (item: Omit<FeedItem, 'id'>) => void
  setFocusSlot: (slot: number | null) => void
  setCounts: (agentId: string, journal: number, pins: number) => void
  noteJournalAdded: (agentId: string) => void
  notePinAdded: (agentId: string) => void
  setMailUnread: (n: number) => void
  setKeepsakes: (agentId: string, list: Keepsake[]) => void
  addKeepsake: (k: Keepsake) => void
  setOverlay: (overlay: OverlayState | null) => void
}

let feedSeq = 0

export const useWorldStore = create<WorldState>((set) => ({
  agents: {},
  traces: {},
  feed: [],
  focusSlot: null,
  pinCounts: {},
  journalCounts: {},
  journalGlow: {},
  mailUnread: 0,
  keepsakes: {},
  overlay: null,

  upsertAgent: (agent) =>
    set((s) => {
      const existing = s.agents[agent.id]
      // keep live session count when a persisted upsert arrives
      const merged = existing ? { ...agent, activeSessions: existing.activeSessions } : agent
      return { agents: { ...s.agents, [agent.id]: merged } }
    }),

  patchAgent: (id, patch) =>
    set((s) => {
      const existing = s.agents[id]
      if (!existing) return s
      return { agents: { ...s.agents, [id]: { ...existing, ...patch } } }
    }),

  setTraces: (traces) =>
    set((s) => ({ traces: { ...s.traces, [traces.agentId]: traces } })),

  pushFeed: (item) =>
    set((s) => ({
      feed: [...s.feed.slice(-(FEED_MAX - 1)), { ...item, id: feedSeq++ }]
    })),

  setFocusSlot: (slot) => set({ focusSlot: slot }),

  setCounts: (agentId, journal, pins) =>
    set((s) => ({
      journalCounts: { ...s.journalCounts, [agentId]: journal },
      pinCounts: { ...s.pinCounts, [agentId]: pins }
    })),

  noteJournalAdded: (agentId) =>
    set((s) => ({
      journalCounts: { ...s.journalCounts, [agentId]: (s.journalCounts[agentId] ?? 0) + 1 },
      journalGlow: { ...s.journalGlow, [agentId]: true }
    })),

  notePinAdded: (agentId) =>
    set((s) => ({
      pinCounts: { ...s.pinCounts, [agentId]: (s.pinCounts[agentId] ?? 0) + 1 }
    })),

  setMailUnread: (n) => set({ mailUnread: n }),

  setKeepsakes: (agentId, list) =>
    set((s) => ({ keepsakes: { ...s.keepsakes, [agentId]: list } })),

  addKeepsake: (k) =>
    set((s) => ({
      keepsakes: {
        ...s.keepsakes,
        [k.agentId]: [...(s.keepsakes[k.agentId] ?? []), k]
      }
    })),

  setOverlay: (overlay) =>
    set((s) => {
      // opening the journal clears its glow
      if (overlay?.type === 'journal') {
        return {
          overlay,
          journalGlow: { ...s.journalGlow, [overlay.agentId]: false }
        }
      }
      return { overlay }
    })
}))

/** First unoccupied room slot, or -1 if the house is full. */
export function nextFreeSlot(agents: Record<string, AgentView>): number {
  const taken = new Set(Object.values(agents).map((a) => a.roomSlot))
  for (let i = 0; i < MAX_RESIDENTS; i++) {
    if (!taken.has(i)) return i
  }
  return -1
}
