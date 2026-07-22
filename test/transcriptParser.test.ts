import { describe, expect, it } from 'vitest'
import { agentIdForDir, parseTranscriptLine } from '../src/main/ingest/transcriptParser'

const CWD = 'D:\\Dev\\sample'

function assistantLine(content: unknown[]): string {
  return JSON.stringify({
    type: 'assistant',
    uuid: 'u-1',
    sessionId: 's-1',
    cwd: CWD,
    timestamp: '2026-07-19T12:00:00.000Z',
    version: '2.1.0',
    gitBranch: 'main',
    message: { model: 'claude-fable-5', role: 'assistant', content }
  })
}

describe('parseTranscriptLine', () => {
  it('maps tool_use blocks to normalized events', () => {
    const line = assistantLine([
      { type: 'text', text: 'Let me look.' },
      { type: 'tool_use', id: 'tu-1', name: 'Read', input: { file_path: 'D:\\Dev\\sample\\a.ts' } },
      { type: 'tool_use', id: 'tu-2', name: 'Bash', input: { command: 'npm test' } },
      { type: 'tool_use', id: 'tu-3', name: 'Grep', input: { pattern: 'foo' } },
      { type: 'tool_use', id: 'tu-4', name: 'mcp__thing__do', input: {} }
    ])
    const events = parseTranscriptLine(line, 'fallback')
    expect(events.map((e) => e.kind)).toEqual(['file_read', 'command_run', 'search', 'tool_other'])
    expect(events[0].filePath).toBe('D:\\Dev\\sample\\a.ts')
    expect(events[1].command).toBe('npm test')
    expect(events[0].model).toBe('claude-fable-5')
    expect(events[0].sessionId).toBe('s-1')
    expect(events[0].ts).toBe(Date.parse('2026-07-19T12:00:00.000Z'))
  })

  it('emits error events for failed tool results', () => {
    const line = JSON.stringify({
      type: 'user',
      uuid: 'u-2',
      sessionId: 's-1',
      cwd: CWD,
      timestamp: '2026-07-19T12:01:00.000Z',
      message: {
        role: 'user',
        content: [
          { type: 'tool_result', tool_use_id: 'tu-2', is_error: true, content: 'boom' },
          { type: 'tool_result', tool_use_id: 'tu-1', content: 'fine' }
        ]
      }
    })
    const events = parseTranscriptLine(line, 'fallback')
    expect(events).toHaveLength(1)
    expect(events[0].kind).toBe('error')
    expect(events[0].isError).toBe(true)
  })

  it('skips garbage, summaries, and lines without cwd', () => {
    expect(parseTranscriptLine('not json at all', 'f')).toEqual([])
    expect(parseTranscriptLine('{"type":"summary","summary":"Did things"}', 'f')).toEqual([])
    expect(parseTranscriptLine('{"type":"assistant","message":{}}', 'f')).toEqual([])
  })

  it('derives a stable agent id per project dir regardless of separators/case', () => {
    expect(agentIdForDir('D:\\Dev\\Sample')).toBe(agentIdForDir('d:/dev/sample'))
    expect(agentIdForDir('D:/Dev/sample')).not.toBe(agentIdForDir('D:/Dev/other'))
  })
})
