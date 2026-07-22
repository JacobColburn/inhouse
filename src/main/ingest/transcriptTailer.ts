import chokidar, { type FSWatcher } from 'chokidar'
import { createReadStream, promises as fs } from 'fs'
import { homedir } from 'os'
import { basename, join } from 'path'
import type { AgentEvent } from '@shared/events'
import { parseTranscriptLine } from './transcriptParser'

/**
 * Watches ~/.claude/projects/** for transcript JSONL growth and streams new
 * complete lines through the parser. Existing content is skipped on startup
 * (history is not replayed as live activity); files created while running
 * are read from the beginning.
 */
export class TranscriptTailer {
  private watcher: FSWatcher | null = null
  /** byte offset of the next unread byte, per file */
  private offsets = new Map<string, number>()
  /** trailing partial line, per file */
  private remainders = new Map<string, string>()
  private busy = new Set<string>()
  private pending = new Set<string>()
  private initialScanDone = false
  private freshWindowMs: number
  private watchDir: string | undefined

  constructor(
    private emit: (e: AgentEvent) => void,
    opts: { freshWindowMs?: number; watchDir?: string } = {}
  ) {
    this.freshWindowMs = opts.freshWindowMs ?? 60_000
    this.watchDir = opts.watchDir
  }

  /**
   * Where transcripts are watched. Override order:
   *   1. `watchDir` constructor option
   *   2. INHOUSE_WATCH_DIR environment variable (legacy: TERMISPOOF_WATCH_DIR)
   *   3. default: ~/.claude/projects
   */
  get root(): string {
    return (
      this.watchDir ??
      process.env['INHOUSE_WATCH_DIR'] ??
      process.env['TERMISPOOF_WATCH_DIR'] ??
      join(homedir(), '.claude', 'projects')
    )
  }

  async start(): Promise<void> {
    this.watcher = chokidar.watch(this.root, {
      ignoreInitial: false,
      persistent: true,
      awaitWriteFinish: false,
      depth: 2
    })
    this.watcher.on('add', (path) => {
      if (!path.endsWith('.jsonl')) return
      void this.onAdd(path)
    })
    this.watcher.on('change', (path) => {
      if (!path.endsWith('.jsonl')) return
      void this.onChange(path)
    })
    this.watcher.on('ready', () => {
      this.initialScanDone = true
    })
  }

  async stop(): Promise<void> {
    await this.watcher?.close()
    this.watcher = null
  }

  private async onAdd(path: string): Promise<void> {
    if (this.offsets.has(path)) return
    // Capture before any await — 'ready' may fire while we stat.
    const discoveredAfterScan = this.initialScanDone
    try {
      const stat = await fs.stat(path)
      // Sessions that appear while we're watching are new — read them fully.
      // Files found during the initial scan are history and must not replay
      // as live activity, except ones created moments before launch.
      const fromStart =
        discoveredAfterScan || Date.now() - stat.birthtimeMs < this.freshWindowMs
      this.offsets.set(path, fromStart ? 0 : stat.size)
      if (fromStart && stat.size > 0) void this.onChange(path)
    } catch {
      this.offsets.set(path, 0)
    }
  }

  private async onChange(path: string): Promise<void> {
    if (this.busy.has(path)) {
      this.pending.add(path)
      return
    }
    this.busy.add(path)
    try {
      await this.drain(path)
    } catch {
      // transient read errors are fine; next change event retries
    } finally {
      this.busy.delete(path)
      if (this.pending.delete(path)) void this.onChange(path)
    }
  }

  private async drain(path: string): Promise<void> {
    const offset = this.offsets.get(path) ?? 0
    const stat = await fs.stat(path)
    if (stat.size <= offset) return

    const chunk = await readFrom(path, offset)
    this.offsets.set(path, offset + Buffer.byteLength(chunk))

    const text = (this.remainders.get(path) ?? '') + chunk
    const lines = text.split('\n')
    // last element is either '' (text ended with \n) or a partial line
    this.remainders.set(path, lines.pop() ?? '')

    const fallbackSession = basename(path, '.jsonl')
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed) continue
      for (const event of parseTranscriptLine(trimmed, fallbackSession)) {
        this.emit(event)
      }
    }
  }
}

function readFrom(path: string, start: number): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = ''
    createReadStream(path, { start, encoding: 'utf8' })
      .on('data', (d) => {
        data += d
      })
      .on('end', () => resolve(data))
      .on('error', reject)
  })
}
