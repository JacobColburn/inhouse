import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '@shared/ipc'
import type { AgentEvent } from '@shared/events'
import type {
  AgentPatch,
  AgentView,
  BoardPin,
  Home,
  JournalEntry,
  Letter,
  Persona,
  RoomTraces,
  WorldSnapshot
} from '@shared/models'
import type { Keepsake } from '@shared/keepsakes'

function on<T>(channel: string): (cb: (payload: T) => void) => () => void {
  return (cb) => {
    const listener = (_e: Electron.IpcRendererEvent, payload: T): void => cb(payload)
    ipcRenderer.on(channel, listener)
    return () => ipcRenderer.removeListener(channel, listener)
  }
}

const api = {
  appVersion: process.env['npm_package_version'] ?? 'dev',

  onAgentEvent: on<AgentEvent>(IPC.agentEvent),
  onAgentUpserted: on<AgentView>(IPC.agentUpserted),
  onTracesUpdated: on<RoomTraces>(IPC.tracesUpdated),
  onJournalAdded: on<JournalEntry>(IPC.journalAdded),
  onPinAdded: on<BoardPin>(IPC.pinAdded),
  onMailAdded: on<Letter>(IPC.mailAdded),
  onKeepsakeAdded: on<Keepsake>(IPC.keepsakeAdded),
  onHomesChanged: on<Home[]>(IPC.homesChanged),

  getSnapshot(): Promise<WorldSnapshot> {
    return ipcRenderer.invoke(IPC.getSnapshot)
  },
  getJournal(agentId: string): Promise<JournalEntry[]> {
    return ipcRenderer.invoke(IPC.getJournal, agentId)
  },
  getBoard(agentId: string): Promise<BoardPin[]> {
    return ipcRenderer.invoke(IPC.getBoard, agentId)
  },
  renameAgent(agentId: string, name: string): Promise<void> {
    return ipcRenderer.invoke(IPC.renameAgent, agentId, name)
  },
  simControl(action: 'play' | 'stop'): Promise<{ ok: boolean; error?: string }> {
    return ipcRenderer.invoke(IPC.simControl, action)
  },
  narrateNow(): Promise<{ ok: boolean }> {
    return ipcRenderer.invoke('termispoof:narrate-now')
  },
  getMail(): Promise<Letter[]> {
    return ipcRenderer.invoke(IPC.getMail)
  },
  markMailRead(): Promise<void> {
    return ipcRenderer.invoke(IPC.markMailRead)
  },
  deliverMailNow(): Promise<{ ok: boolean }> {
    return ipcRenderer.invoke(IPC.deliverMailNow)
  },
  getKeepsakes(agentId: string): Promise<Keepsake[]> {
    return ipcRenderer.invoke(IPC.getKeepsakes, agentId)
  },
  giveGift(agentId: string, item: string): Promise<{ ok: boolean; reason?: string }> {
    return ipcRenderer.invoke(IPC.giveGift, agentId, item)
  },
  createHome(name: string, design?: 'home' | 'office'): Promise<Home> {
    return ipcRenderer.invoke(IPC.createHome, name, design)
  },
  renameHome(homeId: number, name: string): Promise<void> {
    return ipcRenderer.invoke(IPC.renameHome, homeId, name)
  },
  setHomeDesign(homeId: number, design: 'home' | 'office'): Promise<void> {
    return ipcRenderer.invoke(IPC.setHomeDesign, homeId, design)
  },
  moveAgent(agentId: string, homeId: number | null, slot?: number): Promise<{ ok: boolean }> {
    return ipcRenderer.invoke(IPC.moveAgent, agentId, homeId, slot)
  },
  getSettings(): Promise<Record<string, string>> {
    return ipcRenderer.invoke(IPC.getSettings)
  },
  setSetting(key: string, value: string): Promise<void> {
    return ipcRenderer.invoke(IPC.setSetting, key, value)
  },
  updateAgent(agentId: string, patch: AgentPatch): Promise<void> {
    return ipcRenderer.invoke(IPC.updateAgent, agentId, patch)
  },
  regeneratePersona(agentId: string): Promise<Persona | null> {
    return ipcRenderer.invoke(IPC.regeneratePersona, agentId)
  }
}

contextBridge.exposeInMainWorld('termispoof', api)

export type TermispoofApi = typeof api
