import { z } from 'zod'
import type { Letter } from '@shared/models'
import { getDb } from '../store/db'
import { runClaude } from './narrator'

/**
 * Every few journal entries, one of the agents writes the human a letter and
 * puts it in the mailbox. Same rules as the narrator: truthful to real work,
 * in-voice, and failure never breaks anything.
 */

const LETTERS_EVERY_N_ENTRIES = 4

const LetterSchema = z.object({
  subject: z.string().min(1).max(70),
  body: z.string().min(1).max(900)
})

interface JournalRow {
  title: string
  body: string
  name: string
}

function letterPrompt(from: string, others: string[], entries: JournalRow[]): string {
  return [
    `You are ${from}, an AI coding agent who lives in a cozy little house${
      others.length ? ` with ${others.join(' and ')}` : ''
    }. You all work on coding projects for the same human. Write them a short letter to leave in the mailbox out front.`,
    `Recent journal entries from the household (be truthful to these, don't invent work):`,
    JSON.stringify(entries, null, 1),
    `Warm, specific, a little playful — mention what the house has been up to, in your own voice. At most 110 words.`,
    `Respond with ONLY this JSON, no other text:`,
    `{"subject":"...","body":"..."}`
  ].join('\n\n')
}

export function extractLetter(raw: string): z.infer<typeof LetterSchema> | null {
  try {
    const outer = JSON.parse(raw) as { result?: unknown }
    let text = typeof outer.result === 'string' ? outer.result : raw
    const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/)
    if (fence) text = fence[1]
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start === -1 || end <= start) return null
    const parsed = LetterSchema.safeParse(JSON.parse(text.slice(start, end + 1)))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

export class Mailman {
  private busy = false

  constructor(private onMail: (letter: Letter) => void) {}

  /** Called after each journal entry lands; delivers when enough has piled up. */
  async maybeDeliver(): Promise<void> {
    const db = getDb()
    const row = db
      .prepare(
        'SELECT COUNT(*) as n FROM journal_entries WHERE ts > (SELECT COALESCE(MAX(ts), 0) FROM mail)'
      )
      .get() as { n: number }
    if (row.n >= LETTERS_EVERY_N_ENTRIES) await this.deliver(false)
  }

  /** Compose and deliver one letter. `force` guarantees a letter (dev button). */
  async deliver(force: boolean): Promise<boolean> {
    if (this.busy) return false
    this.busy = true
    try {
      const db = getDb()
      const entries = db
        .prepare(
          `SELECT j.title, j.body, a.name FROM journal_entries j
           JOIN agents a ON a.id = j.agent_id ORDER BY j.ts DESC LIMIT 6`
        )
        .all() as JournalRow[]
      const agents = db
        .prepare('SELECT name FROM agents WHERE room_slot >= 0')
        .all() as { name: string }[]
      if (agents.length === 0) return false
      const from = agents[Math.floor(Math.random() * agents.length)].name
      const others = agents.map((a) => a.name).filter((n) => n !== from)

      let letter: z.infer<typeof LetterSchema> | null = null
      if (entries.length > 0) {
        const raw = await runClaude(letterPrompt(from, others, entries))
        if (raw) letter = extractLetter(raw)
      }
      if (!letter) {
        if (!force) return false
        letter = {
          subject: 'The mailbox works!',
          body: `Just testing the flag. Once we've put in a few good work days you'll find real letters here — usually about whatever we've been building, occasionally about the state of the coffee situation.\n\n— ${from}`
        }
      }

      const ts = Date.now()
      const result = db
        .prepare('INSERT INTO mail (ts, from_name, subject, body, read) VALUES (?, ?, ?, ?, 0)')
        .run(ts, from, letter.subject, letter.body)
      this.onMail({
        id: String(result.lastInsertRowid),
        ts,
        from,
        subject: letter.subject,
        body: letter.body,
        read: false
      })
      return true
    } catch {
      return false
    } finally {
      this.busy = false
    }
  }
}
