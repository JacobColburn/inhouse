import { app, BrowserWindow, ipcMain, shell } from 'electron'
import { join } from 'path'
import { IPC } from '@shared/ipc'
import type { AgentEvent } from '@shared/events'
import type { AgentPatch, WorldSnapshot } from '@shared/models'
import { TranscriptTailer } from './ingest/transcriptTailer'
import { SimPlayer } from './sim/simPlayer'
import { getDb, closeDb } from './store/db'
import { AgentRegistry } from './store/agentRegistry'
import { TracesEngine } from './store/tracesEngine'
import { SessionDigester } from './persona/digester'
import { Narrator, DEFAULT_PERSONA } from './persona/narrator'
import { Mailman } from './persona/mailman'
import { KeepsakeEngine } from './store/keepsakeEngine'
import { HomeService } from './store/homes'
import { allSettings, getSetting, setSetting } from './store/settings'

let mainWindow: BrowserWindow | null = null

function send(channel: string, payload: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload)
  }
}

const homes = new HomeService(() => {
  // moves/renames touch homes AND agent addresses — push both
  send(IPC.homesChanged, homes.list())
  for (const agent of registry.all()) send(IPC.agentUpserted, agent)
})
const registry = new AgentRegistry(
  (agent) => send(IPC.agentUpserted, agent),
  () => homes.firstVacancy()
)
const traces = new TracesEngine((t) => {
  send(IPC.tracesUpdated, t)
  keepsakes.evaluate(t.agentId, t)
})
const digester = new SessionDigester()
const mailman = new Mailman((letter) => send(IPC.mailAdded, letter))
const keepsakes = new KeepsakeEngine((k) => send(IPC.keepsakeAdded, k))
const narrator = new Narrator({
  getPersona: (agentId) => {
    const agent = registry.get(agentId)
    if (!agent) return null
    return { name: agent.name, persona: agent.persona ?? DEFAULT_PERSONA }
  },
  setPersona: (agentId, persona) => registry.setPersona(agentId, persona),
  onJournal: (entry) => {
    send(IPC.journalAdded, entry)
    void mailman.maybeDeliver()
    const t = traces.read(entry.agentId)
    if (t) keepsakes.evaluate(entry.agentId, t)
  },
  onPin: (pin) => send(IPC.pinAdded, pin),
  getHouseholdNotes: (agentId) => keepsakes.takeUnmentioned(agentId)
})

/** Sessions idle this long get narrated into the journal. */
const NARRATE_IDLE_MS = 15 * 60_000

function onRealEvent(e: AgentEvent): void {
  const isNew = registry.ensure(e)
  if (isNew) {
    const agent = registry.get(e.agentId)
    if (agent) void narrator.seedPersona(agent.id, agent.name, agent.projectDir)
  }
  traces.accumulate(e)
  digester.accumulate(e)
  send(IPC.agentEvent, e)
}

/** Sim events animate the house but never touch the database. */
function onSimEvent(e: AgentEvent): void {
  send(IPC.agentEvent, e)
}

// constructed in whenReady so the watchDir setting can come from the DB
let tailer: TranscriptTailer | null = null
const sim = new SimPlayer(onSimEvent)

function narrateIdleSessions(idleMs: number): void {
  if (getSetting('narration') === 'off') return
  for (const digest of digester.takeIdleSessions(Date.now(), idleMs)) {
    if (SessionDigester.worthNarrating(digest)) void narrator.narrate(digest)
  }
}

function simScriptPath(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'sim-scripts', 'demo-session.json')
    : join(app.getAppPath(), 'sim-scripts', 'demo-session.json')
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    title: 'Inhouse',
    backgroundColor: '#1a1626',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => mainWindow?.show())

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  getDb()

  ipcMain.handle(IPC.simControl, async (_e, action: 'play' | 'stop') => {
    if (action === 'play') return sim.play(simScriptPath())
    sim.stop()
    return { ok: true }
  })

  ipcMain.handle(IPC.getSnapshot, (): WorldSnapshot => {
    return { homes: homes.list(), agents: registry.all(), traces: traces.readAll() }
  })

  ipcMain.handle(IPC.createHome, (_e, name: string, design?: 'home' | 'office') =>
    homes.create(name, design)
  )
  ipcMain.handle(IPC.renameHome, (_e, homeId: number, name: string) =>
    homes.rename(homeId, name)
  )
  ipcMain.handle(IPC.setHomeDesign, (_e, homeId: number, design: 'home' | 'office') =>
    homes.setDesign(homeId, design)
  )
  ipcMain.handle(IPC.moveAgent, (_e, agentId: string, homeId: number | null, slot?: number) => {
    return { ok: homes.moveAgent(agentId, homeId, slot) }
  })
  ipcMain.handle(IPC.getSettings, () => allSettings())
  ipcMain.handle(IPC.setSetting, (_e, key: string, value: string) => setSetting(key, value))

  ipcMain.handle(IPC.getJournal, (_e, agentId: string) => {
    return getDb()
      .prepare(
        'SELECT id, agent_id as agentId, session_id as sessionId, ts, title, body FROM journal_entries WHERE agent_id = ? ORDER BY ts DESC LIMIT 50'
      )
      .all(agentId)
  })

  ipcMain.handle(IPC.getBoard, (_e, agentId: string) => {
    return getDb()
      .prepare(
        'SELECT id, agent_id as agentId, kind, text, ts FROM board_pins WHERE agent_id = ? ORDER BY ts DESC LIMIT 24'
      )
      .all(agentId)
  })

  ipcMain.handle(IPC.renameAgent, (_e, agentId: string, name: string) => {
    registry.rename(agentId, name)
  })

  ipcMain.handle(IPC.updateAgent, (_e, agentId: string, patch: AgentPatch) => {
    registry.update(agentId, patch)
  })

  ipcMain.handle(IPC.regeneratePersona, async (_e, agentId: string) => {
    const agent = registry.get(agentId)
    if (!agent) return null
    await narrator.seedPersona(agentId, agent.name, agent.projectDir)
    return registry.get(agentId)?.persona ?? null
  })

  // Dev helper: narrate whatever sessions are currently tracked, right now.
  ipcMain.handle('termispoof:narrate-now', () => {
    narrateIdleSessions(0)
    return { ok: true }
  })

  ipcMain.handle(IPC.getMail, () => {
    return getDb()
      .prepare(
        'SELECT id, ts, from_name as "from", subject, body, read FROM mail ORDER BY ts DESC LIMIT 30'
      )
      .all()
      .map((r) => ({ ...(r as object), read: !!(r as { read: number }).read }))
  })

  ipcMain.handle(IPC.markMailRead, () => {
    getDb().prepare('UPDATE mail SET read = 1 WHERE read = 0').run()
  })

  ipcMain.handle(IPC.deliverMailNow, async () => {
    return { ok: await mailman.deliver(true) }
  })

  ipcMain.handle(IPC.getKeepsakes, (_e, agentId: string) => keepsakes.list(agentId))

  ipcMain.handle(IPC.giveGift, (_e, agentId: string, item: string) => {
    const created = keepsakes.gift(agentId, item)
    if (!created) return { ok: false, reason: 'already-owned' }
    // the recipient notices right away
    const agent = registry.get(agentId)
    send(IPC.agentEvent, {
      id: `gift-${created.id}`,
      ts: Date.now(),
      source: 'sim',
      agentId,
      sessionId: 'gift',
      projectDir: agent?.projectDir ?? '',
      kind: 'gift'
    })
    return { ok: true }
  })

  createWindow()
  traces.start()
  // watch dir precedence: settings row (set in the UI) > env var > default
  // (|| so an empty string falls through to the defaults)
  tailer = new TranscriptTailer(onRealEvent, {
    watchDir: getSetting('watchDir') || undefined
  })
  void tailer.start()
  setInterval(() => narrateIdleSessions(NARRATE_IDLE_MS), 60_000)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

app.on('will-quit', () => {
  void tailer?.stop()
  sim.stop()
  traces.stop()
  closeDb()
})
