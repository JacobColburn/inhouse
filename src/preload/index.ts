import { contextBridge, ipcRenderer } from 'electron'
import { IPC } from '@shared/ipc'
import type { AgentEvent } from '@shared/events'
import type {
  AgentView,
  BoardPin,
  JournalEntry,
  Letter,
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
  }
}

contextBridge.exposeInMainWorld('termispoof', api)

export type TermispoofApi = typeof api
