import type { AgentEvent } from '@shared/events'
import type { AgentView } from '@shared/models'
import { basename, bucketFor } from '@renderer/behavior/coalescer'
import { getBrain } from '@renderer/behavior/brains'
import { applyMood } from '@renderer/behavior/mood'
import { nextFreeSlot, useWorldStore } from './worldStore'

/**
 * Single entry point for events regardless of origin (IPC from main, the
 * DevPanel, or sim playback). Updates the store for React-rendered things
 * and feeds the per-agent coalescer buckets for the 60fps behavior layer.
 */

const PALETTE = ['#e8a87c', '#7fb3d5', '#a3c9a8', '#c9a0dc', '#e5c07b', '#d58a8a']

/** sessionId -> last activity ts, per agent. Live = any session seen recently. */
const sessionsByAgent = new Map<string, Map<string, number>>()
const SESSION_STALE_MS = 5 * 60 * 1000

/** Agent ids we've already hydrated/announced — a real newcomer is one NOT in here yet. */
const knownAgentIds = new Set<string>()

function colorFor(seed: string): string {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return PALETTE[h % PALETTE.length]
}

function nameFor(projectDir: string): string {
  const base = basename(projectDir.replace(/[\\/]+$/, ''))
  return base.length > 0 ? base : 'Agent'
}

function ensureAgent(e: AgentEvent): AgentView | null {
  const store = useWorldStore.getState()
  const existing = store.agents[e.agentId]
  if (existing) return existing
  // renderer-side creation only happens for sim/dev events; find any home
  // with a free room (main-process agents arrive already housed via upsert)
  let homeId: number | null = null
  let slot = -1
  for (const home of Object.values(store.homes)) {
    const free = nextFreeSlot(store.agents, home.id)
    if (free !== -1) {
      homeId = home.id
      slot = free
      break
    }
  }
  if (homeId === null) return null // street is full
  const agent: AgentView = {
    id: e.agentId,
    name: nameFor(e.projectDir),
    color: colorFor(e.agentId),
    projectDir: e.projectDir,
    model: e.model,
    homeId,
    roomSlot: slot,
    mood: 0,
    activeSessions: 0
  }
  store.upsertAgent(agent)
  return agent
}

function feedText(e: AgentEvent): string | null {
  switch (e.kind) {
    case 'file_read':
      return e.filePath ? `is reading ${basename(e.filePath)}` : 'is reading'
    case 'file_write':
      return e.filePath ? `is writing ${basename(e.filePath)}` : 'is writing'
    case 'file_edit':
      return e.filePath ? `is editing ${basename(e.filePath)}` : 'is editing'
    case 'search':
      return 'is digging around'
    case 'command_run':
      return e.command ? `ran \`${e.command.slice(0, 40)}\`` : 'is running commands'
    case 'web_fetch':
      return 'is browsing the web'
    case 'error':
      return 'hit a snag'
    case 'session_start':
      return 'started the day'
    case 'session_end':
      return 'wrapped up'
    case 'permission_wait':
      return 'is waiting on you'
    case 'gift':
      return 'got a gift! 🎁'
    default:
      return null
  }
}

/** Only some kinds are interesting enough for the ticker, and never twice in a row. */
const lastFeedByAgent = new Map<string, string>()

function updateSessions(e: AgentEvent): void {
  let sessions = sessionsByAgent.get(e.agentId)
  if (!sessions) {
    sessions = new Map()
    sessionsByAgent.set(e.agentId, sessions)
  }
  if (e.kind === 'session_end') {
    sessions.delete(e.sessionId)
  } else {
    sessions.set(e.sessionId, e.ts)
  }
  // sweep stale
  const cutoff = Date.now() - SESSION_STALE_MS
  for (const [id, ts] of sessions) {
    if (ts < cutoff) sessions.delete(id)
  }
  const store = useWorldStore.getState()
  const agent = store.agents[e.agentId]
  if (agent && agent.activeSessions !== sessions.size) {
    store.patchAgent(e.agentId, { activeSessions: sessions.size })
  }
}

/** Subscribe to the main process and hydrate persisted state. Returns an unsubscribe. */
export function connectToMain(): () => void {
  const bridge = window.termispoof
  if (typeof bridge?.onAgentEvent !== 'function') return () => {}

  const store = useWorldStore.getState()
  const subs = [
    bridge.onAgentEvent(handleEvent),
    bridge.onAgentUpserted((agent) => {
      const isNewcomer = !knownAgentIds.has(agent.id)
      knownAgentIds.add(agent.id)
      useWorldStore.getState().upsertAgent(agent)
      if (isNewcomer) useWorldStore.getState().setNewResident(agent.id)
    }),
    bridge.onTracesUpdated((t) => useWorldStore.getState().setTraces(t)),
    bridge.onJournalAdded((entry) => useWorldStore.getState().noteJournalAdded(entry.agentId)),
    bridge.onPinAdded((pin) => {
      if (pin.agentId) useWorldStore.getState().notePinAdded(pin.agentId)
    }),
    bridge.onMailAdded(() => {
      const s = useWorldStore.getState()
      s.setMailUnread(s.mailUnread + 1)
    }),
    bridge.onKeepsakeAdded((k) => useWorldStore.getState().addKeepsake(k)),
    bridge.onHomesChanged((homes) => useWorldStore.getState().setHomes(homes))
  ]

  void bridge.getMail?.().then((letters) => {
    store.setMailUnread(letters.filter((l) => !l.read).length)
  })

  void bridge.getSnapshot().then(async (snapshot) => {
    store.setHomes(snapshot.homes ?? [])
    for (const agent of snapshot.agents) {
      knownAgentIds.add(agent.id)
      store.upsertAgent(agent)
    }
    for (const t of snapshot.traces) store.setTraces(t)
    for (const agent of snapshot.agents) {
      const [journal, pins, keeps] = await Promise.all([
        bridge.getJournal(agent.id),
        bridge.getBoard(agent.id),
        bridge.getKeepsakes(agent.id)
      ])
      useWorldStore.getState().setCounts(agent.id, journal.length, pins.length)
      useWorldStore.getState().setKeepsakes(agent.id, keeps)
    }
  })

  return () => subs.forEach((off) => off())
}

export function handleEvent(e: AgentEvent): void {
  const agent = ensureAgent(e)
  if (!agent) return

  bucketFor(e.agentId).add(e)
  updateSessions(e)

  const brain = getBrain(e.agentId)
  brain.mood = applyMood(brain.mood, e.kind)

  const text = feedText(e)
  if (text && lastFeedByAgent.get(e.agentId) !== text) {
    lastFeedByAgent.set(e.agentId, text)
    useWorldStore.getState().pushFeed({
      ts: e.ts,
      agentId: e.agentId,
      agentName: agent.name,
      color: agent.color,
      text
    })
  }
}
