import type { AgentEvent } from '@shared/events'
import { basename } from 'path'

/**
 * Pure per-session rollup of what actually happened — the factual fuel the
 * narrator turns into an in-voice journal entry. No LLM involved.
 */
export interface SessionDigest {
  agentId: string
  sessionId: string
  startedAt: number
  endedAt: number
  filesRead: string[]
  filesTouched: string[]
  commands: string[]
  searches: number
  webLookups: number
  errors: number
  recoveredAfterError: boolean
  eventCount: number
}

const LIST_CAP = 12

export class SessionDigester {
  private digests = new Map<string, SessionDigest>()

  accumulate(e: AgentEvent): void {
    const key = `${e.agentId}:${e.sessionId}`
    let d = this.digests.get(key)
    if (!d) {
      d = {
        agentId: e.agentId,
        sessionId: e.sessionId,
        startedAt: e.ts,
        endedAt: e.ts,
        filesRead: [],
        filesTouched: [],
        commands: [],
        searches: 0,
        webLookups: 0,
        errors: 0,
        recoveredAfterError: false,
        eventCount: 0
      }
      this.digests.set(key, d)
    }
    d.endedAt = Math.max(d.endedAt, e.ts)
    d.eventCount++

    const file = e.filePath ? basename(e.filePath) : undefined
    switch (e.kind) {
      case 'file_read':
        if (file) pushCapped(d.filesRead, file)
        break
      case 'file_write':
      case 'file_edit':
        if (file) pushCapped(d.filesTouched, file)
        if (d.errors > 0) d.recoveredAfterError = true
        break
      case 'command_run':
        if (e.command) pushCapped(d.commands, e.command)
        if (d.errors > 0) d.recoveredAfterError = true
        break
      case 'search':
        d.searches++
        break
      case 'web_fetch':
        d.webLookups++
        break
      case 'error':
        d.errors++
        break
    }
  }

  /** Sessions whose last event is older than idleMs, removed from tracking. */
  takeIdleSessions(now: number, idleMs: number): SessionDigest[] {
    const done: SessionDigest[] = []
    for (const [key, d] of this.digests) {
      if (now - d.endedAt >= idleMs) {
        done.push(d)
        this.digests.delete(key)
      }
    }
    return done
  }

  /** A digest with enough substance to be worth a journal entry. */
  static worthNarrating(d: SessionDigest): boolean {
    return d.eventCount >= 5 && (d.filesTouched.length > 0 || d.filesRead.length >= 3)
  }
}

function pushCapped(list: string[], value: string): void {
  if (list.includes(value)) return
  if (list.length >= LIST_CAP) return
  list.push(value)
}
