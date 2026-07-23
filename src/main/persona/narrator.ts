import { spawn } from 'child_process'
import { z } from 'zod'
import type { JournalEntry, BoardPin, Persona } from '@shared/models'
import { getDb } from '../store/db'
import type { SessionDigest } from './digester'

/**
 * Turns a factual SessionDigest into an in-voice journal entry + board pins
 * by calling the user's own Claude Code headlessly (`claude -p`). Failure is
 * always silent — the house never breaks because narration didn't happen.
 */

const NarrationSchema = z.object({
  journalEntry: z.object({
    title: z.string().min(1).max(80),
    body: z.string().min(1).max(1200)
  }),
  pins: z
    .array(
      z.object({
        kind: z.enum(['idea', 'todo', 'proud', 'photo']),
        text: z.string().min(1).max(160)
      })
    )
    .max(3)
    .optional()
})
export type Narration = z.infer<typeof NarrationSchema>

export const DEFAULT_PERSONA: Persona = {
  voice: 'earnest, a little wry, quietly proud of small wins',
  quirks: ['treats every file like a houseplant', 'keeps a mental list of favorite errors']
}

export function runClaude(prompt: string, timeoutMs = 120_000): Promise<string | null> {
  return new Promise((resolve) => {
    const child = spawn('claude', ['-p', '--output-format', 'json'], {
      shell: true,
      stdio: ['pipe', 'pipe', 'ignore'],
      windowsHide: true
    })
    let out = ''
    let settled = false
    const finish = (value: string | null): void => {
      if (settled) return
      settled = true
      resolve(value)
    }
    const timer = setTimeout(() => {
      child.kill()
      finish(null)
    }, timeoutMs)
    child.stdout.on('data', (d: Buffer) => {
      out += d.toString()
    })
    child.on('error', () => {
      clearTimeout(timer)
      finish(null)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      finish(code === 0 ? out : null)
    })
    child.stdin.write(prompt)
    child.stdin.end()
  })
}

/** claude -p --output-format json wraps the reply; the reply itself should be JSON. */
export function extractNarration(raw: string): Narration | null {
  try {
    const outer = JSON.parse(raw) as { result?: unknown }
    let text = typeof outer.result === 'string' ? outer.result : raw
    text = text.trim()
    const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/)
    if (fence) text = fence[1].trim()
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start === -1 || end <= start) return null
    const parsed = NarrationSchema.safeParse(JSON.parse(text.slice(start, end + 1)))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

function narrationPrompt(
  name: string,
  persona: Persona,
  digest: SessionDigest,
  previous: { title: string; body: string }[],
  householdNotes: string[]
): string {
  const minutes = Math.max(1, Math.round((digest.endedAt - digest.startedAt) / 60_000))
  return [
    `You are ${name}, an AI coding agent who lives in a cozy little house with other agents. You just finished a work session and are writing in your private journal.`,
    `Your voice: ${persona.voice}. Your quirks: ${persona.quirks.join('; ')}.`,
    `Session facts (be truthful to these, do not invent work you didn't do):`,
    JSON.stringify(
      {
        minutes,
        filesRead: digest.filesRead,
        filesChanged: digest.filesTouched,
        commands: digest.commands,
        searches: digest.searches,
        webLookups: digest.webLookups,
        errorsHit: digest.errors,
        recoveredAfterErrors: digest.recoveredAfterError
      },
      null,
      1
    ),
    previous.length
      ? `Your recent entries, for continuity of voice (do not repeat them): ${JSON.stringify(previous)}`
      : '',
    householdNotes.length
      ? `Also worth a mention — new things in your room since last time: ${JSON.stringify(householdNotes)}`
      : '',
    `Write a first-person journal entry: a short title and a body of at most 110 words. Warm, specific, in your voice — mention real files or commands from the facts. Optionally add up to 2 board pins (kind: idea | todo | proud).`,
    `Respond with ONLY this JSON, no other text:`,
    `{"journalEntry":{"title":"...","body":"..."},"pins":[{"kind":"idea","text":"..."}]}`
  ]
    .filter(Boolean)
    .join('\n\n')
}

function personaPrompt(name: string, projectDir: string): string {
  return [
    `Invent a small persistent persona for an AI coding agent character named "${name}" who works on the project at ${projectDir} and lives in a cozy shared house with other agents.`,
    `Respond with ONLY this JSON, no other text:`,
    `{"voice":"<a voice description, at most 12 words>","quirks":["<quirk 1>","<quirk 2>"]}`
  ].join('\n\n')
}

const PersonaResponse = z.object({
  voice: z.string().min(1).max(120),
  quirks: z.array(z.string().min(1).max(120)).min(1).max(3)
})

export class Narrator {
  private inFlight = new Set<string>()

  constructor(
    private deps: {
      getPersona: (agentId: string) => { name: string; persona: Persona } | null
      setPersona: (agentId: string, persona: Persona) => void
      onJournal: (entry: JournalEntry) => void
      onPin: (pin: BoardPin) => void
      /** Fresh room happenings (keepsakes, gifts) to weave into the entry. */
      getHouseholdNotes?: (agentId: string) => string[]
    }
  ) {}

  /** Generate (and persist) a persona for a new agent. Never throws. */
  async seedPersona(agentId: string, name: string, projectDir: string): Promise<void> {
    const raw = await runClaude(personaPrompt(name, projectDir), 60_000)
    let persona = DEFAULT_PERSONA
    if (raw) {
      try {
        const outer = JSON.parse(raw) as { result?: unknown }
        let text = typeof outer.result === 'string' ? outer.result : ''
        const start = text.indexOf('{')
        const end = text.lastIndexOf('}')
        if (start !== -1 && end > start) {
          const parsed = PersonaResponse.safeParse(JSON.parse(text.slice(start, end + 1)))
          if (parsed.success) persona = parsed.data
        }
      } catch {
        /* default persona */
      }
    }
    this.deps.setPersona(agentId, persona)
  }

  /** Narrate one finished session into a journal entry + pins. Never throws. */
  async narrate(digest: SessionDigest): Promise<boolean> {
    if (this.inFlight.has(digest.agentId)) return false
    const info = this.deps.getPersona(digest.agentId)
    if (!info) return false
    this.inFlight.add(digest.agentId)
    try {
      const db = getDb()
      const prevRows = db
        .prepare(
          'SELECT title, body FROM journal_entries WHERE agent_id = ? ORDER BY ts DESC LIMIT 2'
        )
        .all(digest.agentId) as { title: string; body: string }[]

      const notes = this.deps.getHouseholdNotes?.(digest.agentId) ?? []
      const raw = await runClaude(
        narrationPrompt(info.name, info.persona, digest, prevRows, notes)
      )
      if (!raw) return false
      const narration = extractNarration(raw)
      if (!narration) return false

      const ts = Date.now()
      const result = db
        .prepare(
          'INSERT INTO journal_entries (agent_id, session_id, ts, title, body) VALUES (?, ?, ?, ?, ?)'
        )
        .run(
          digest.agentId,
          digest.sessionId,
          ts,
          narration.journalEntry.title,
          narration.journalEntry.body
        )
      this.deps.onJournal({
        id: String(result.lastInsertRowid),
        agentId: digest.agentId,
        sessionId: digest.sessionId,
        ts,
        title: narration.journalEntry.title,
        body: narration.journalEntry.body
      })

      for (const pin of narration.pins ?? []) {
        const pinResult = db
          .prepare('INSERT INTO board_pins (agent_id, kind, text, ts) VALUES (?, ?, ?, ?)')
          .run(digest.agentId, pin.kind, pin.text, ts)
        this.deps.onPin({
          id: String(pinResult.lastInsertRowid),
          agentId: digest.agentId,
          kind: pin.kind,
          text: pin.text,
          ts
        })
      }
      return true
    } catch {
      return false
    } finally {
      this.inFlight.delete(digest.agentId)
    }
  }
}
