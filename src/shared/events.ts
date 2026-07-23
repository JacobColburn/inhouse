import { z } from 'zod'

export const EventKindSchema = z.enum([
  'session_start',
  'session_end',
  'file_read',
  'file_write',
  'file_edit',
  'search',
  'command_run',
  'web_fetch',
  'error',
  'permission_wait',
  'gift',
  'tool_other',
  'assistant_text',
  'thinking'
])
export type EventKind = z.infer<typeof EventKindSchema>

export const AgentEventSchema = z.object({
  id: z.string(),
  ts: z.number(),
  source: z.enum(['transcript', 'hook', 'sim', 'dev']),
  agentId: z.string(),
  sessionId: z.string(),
  projectDir: z.string(),
  kind: EventKindSchema,
  toolName: z.string().optional(),
  filePath: z.string().optional(),
  command: z.string().optional(),
  isError: z.boolean().optional(),
  model: z.string().optional()
})
export type AgentEvent = z.infer<typeof AgentEventSchema>

/** Map a Claude Code tool name to a normalized event kind. */
export function kindForTool(toolName: string): EventKind {
  switch (toolName) {
    case 'Read':
      return 'file_read'
    case 'Write':
    case 'NotebookEdit':
      return 'file_write'
    case 'Edit':
    case 'MultiEdit':
      return 'file_edit'
    case 'Grep':
    case 'Glob':
      return 'search'
    case 'Bash':
    case 'PowerShell':
    case 'BashOutput':
      return 'command_run'
    case 'WebFetch':
    case 'WebSearch':
      return 'web_fetch'
    default:
      return 'tool_other'
  }
}
