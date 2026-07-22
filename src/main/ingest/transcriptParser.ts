import { z } from 'zod'
import { kindForTool, type AgentEvent } from '@shared/events'

/**
 * Turns raw Claude Code transcript JSONL lines into normalized AgentEvents.
 * The format is undocumented — everything is permissive; unknown shapes are
 * skipped, never thrown.
 */

const ToolUseBlock = z
  .object({
    type: z.literal('tool_use'),
    id: z.string().optional(),
    name: z.string(),
    input: z.record(z.string(), z.unknown()).optional()
  })
  .passthrough()

const ToolResultBlock = z
  .object({
    type: z.literal('tool_result'),
    tool_use_id: z.string().optional(),
    is_error: z.boolean().optional()
  })
  .passthrough()

const TranscriptLine = z
  .object({
    type: z.string(),
    uuid: z.string().optional(),
    sessionId: z.string().optional(),
    cwd: z.string().optional(),
    timestamp: z.string().optional(),
    isSidechain: z.boolean().optional(),
    message: z
      .object({
        model: z.string().optional(),
        content: z.unknown().optional()
      })
      .passthrough()
      .optional()
  })
  .passthrough()

function normalizeDir(dir: string): string {
  return dir.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
}

/** Stable agent id derived from the project directory. */
export function agentIdForDir(dir: string): string {
  const norm = normalizeDir(dir)
  let h = 5381
  for (let i = 0; i < norm.length; i++) h = ((h << 5) + h + norm.charCodeAt(i)) >>> 0
  return `cc-${h.toString(36)}`
}

function extractPath(input: Record<string, unknown> | undefined): string | undefined {
  if (!input) return undefined
  for (const key of ['file_path', 'path', 'notebook_path']) {
    const v = input[key]
    if (typeof v === 'string' && v.length > 0) return v
  }
  return undefined
}

/**
 * Parse one JSONL line into zero or more events.
 * `fallbackSession` comes from the filename when the line has no sessionId.
 */
export function parseTranscriptLine(raw: string, fallbackSession: string): AgentEvent[] {
  let json: unknown
  try {
    json = JSON.parse(raw)
  } catch {
    return []
  }
  const parsed = TranscriptLine.safeParse(json)
  if (!parsed.success) return []
  const line = parsed.data

  const cwd = line.cwd
  if (!cwd) return [] // summary lines etc. carry no cwd — nothing to animate

  const sessionId = line.sessionId ?? fallbackSession
  const agentId = agentIdForDir(cwd)
  const ts = line.timestamp ? Date.parse(line.timestamp) || Date.now() : Date.now()
  const base = {
    ts,
    source: 'transcript' as const,
    agentId,
    sessionId,
    projectDir: cwd
  }

  const content = line.message?.content
  const blocks = Array.isArray(content) ? content : []
  const events: AgentEvent[] = []

  if (line.type === 'assistant') {
    const model = line.message?.model
    blocks.forEach((block, i) => {
      const tu = ToolUseBlock.safeParse(block)
      if (!tu.success) return
      const input = tu.data.input as Record<string, unknown> | undefined
      const command = typeof input?.command === 'string' ? input.command.slice(0, 120) : undefined
      events.push({
        ...base,
        id: tu.data.id ?? `${line.uuid ?? sessionId}-${i}`,
        kind: kindForTool(tu.data.name),
        toolName: tu.data.name,
        filePath: extractPath(input),
        command,
        model
      })
    })
  } else if (line.type === 'user') {
    blocks.forEach((block, i) => {
      const tr = ToolResultBlock.safeParse(block)
      if (!tr.success || !tr.data.is_error) return
      events.push({
        ...base,
        id: `${tr.data.tool_use_id ?? line.uuid ?? sessionId}-err-${i}`,
        kind: 'error',
        isError: true
      })
    })
  }

  return events
}
