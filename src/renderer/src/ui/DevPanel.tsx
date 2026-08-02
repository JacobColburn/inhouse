import { useState, type JSX } from 'react'
import type { AgentEvent, EventKind } from '@shared/events'
import { handleEvent } from '@renderer/state/ingestClient'
import { useWorldStore } from '@renderer/state/worldStore'
import { PANEL } from './theme'

/**
 * Dev-only harness: inject fake event bursts through the exact same path
 * real events take. Proves the coalescer (50 reads -> ONE performance).
 */

let seq = 0

const FAKE_FILES = [
  'src/parser.ts',
  'src/index.ts',
  'lib/coalescer.ts',
  'README.md',
  'test/fsm.test.ts',
  'src/scene/House.tsx'
]
const FAKE_CMDS = ['npm test', 'npm run build', 'git status', 'npx tsc --noEmit']

function emit(agentId: string, kind: EventKind, extra?: Partial<AgentEvent>): void {
  handleEvent({
    id: `dev-${seq++}`,
    ts: Date.now(),
    source: 'dev',
    agentId,
    sessionId: `dev-session-${agentId}`,
    projectDir: `D:/Dev/${agentId}`,
    kind,
    ...extra
  })
}

function burst(agentId: string, kind: EventKind, count: number): void {
  for (let i = 0; i < count; i++) {
    const extra: Partial<AgentEvent> = {}
    if (kind === 'file_read' || kind === 'file_write' || kind === 'file_edit') {
      extra.filePath = FAKE_FILES[i % FAKE_FILES.length]
    }
    if (kind === 'command_run') {
      extra.command = FAKE_CMDS[i % FAKE_CMDS.length]
    }
    emit(agentId, kind, extra)
  }
}

const BTN: React.CSSProperties = {
  borderRadius: 6,
  padding: '3px 8px',
  fontSize: 11,
  fontFamily: 'ui-monospace, monospace'
}

export function DevPanel(): JSX.Element | null {
  const agents = useWorldStore((s) => s.agents)
  const ids = Object.keys(agents)
  const [sel, setSel] = useState<string>('')
  const [open, setOpen] = useState(false)
  const active = sel && agents[sel] ? sel : ids[0]

  if (ids.length === 0) return null

  if (!open) {
    return (
      <button
        className="ih-btn"
        onClick={() => setOpen(true)}
        style={{
          ...BTN,
          position: 'fixed',
          top: 10,
          left: 10,
          zIndex: 20,
          opacity: 0.7
        }}
        title="Developer event harness"
      >
        ⚙ dev
      </button>
    )
  }

  return (
    <div
      style={{
        position: 'fixed',
        top: 10,
        left: 10,
        ...PANEL,
        padding: 10,
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        zIndex: 20,
        fontFamily: 'ui-monospace, monospace'
      }}
    >
      <div
        style={{ color: '#9a8fb8', fontSize: 10, letterSpacing: 1, cursor: 'pointer' }}
        onClick={() => setOpen(false)}
      >
        DEV EVENTS ✕
      </div>
      <select
        value={active}
        onChange={(e) => setSel(e.target.value)}
        className="ih-btn"
        style={{ ...BTN, padding: '3px 4px' }}
      >
        {ids.map((id) => (
          <option key={id} value={id}>
            {agents[id].name}
          </option>
        ))}
      </select>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
        <button className="ih-btn" style={BTN} onClick={() => burst(active, 'file_read', 50)}>
          50 reads
        </button>
        <button className="ih-btn" style={BTN} onClick={() => burst(active, 'file_edit', 12)}>
          write streak
        </button>
        <button className="ih-btn" style={BTN} onClick={() => burst(active, 'command_run', 8)}>
          commands
        </button>
        <button className="ih-btn" style={BTN} onClick={() => burst(active, 'search', 15)}>
          search
        </button>
        <button className="ih-btn" style={BTN} onClick={() => burst(active, 'web_fetch', 4)}>
          web
        </button>
        <button className="ih-btn" style={BTN} onClick={() => emit(active, 'error', { isError: true })}>
          error
        </button>
        <button className="ih-btn" style={BTN} onClick={() => emit(active, 'permission_wait')}>
          permission
        </button>
        <button className="ih-btn" style={BTN} onClick={() => emit(active, 'session_start')}>
          start session
        </button>
        <button className="ih-btn" style={BTN} onClick={() => emit(active, 'session_end')}>
          end session
        </button>
      </div>
      <div style={{ display: 'flex', gap: 4 }}>
        <button
          className="ih-btn"
          style={{ ...BTN, flex: 1 }}
          onClick={() => void window.termispoof?.simControl?.('play')}
        >
          ▶ play demo
        </button>
        <button
          className="ih-btn"
          style={{ ...BTN, flex: 1 }}
          onClick={() => void window.termispoof?.simControl?.('stop')}
        >
          ■ stop
        </button>
      </div>
      <button className="ih-btn" style={BTN} onClick={() => void window.termispoof?.narrateNow?.()}>
        ✎ narrate open sessions now
      </button>
      <button className="ih-btn" style={BTN} onClick={() => void window.termispoof?.deliverMailNow?.()}>
        ✉ deliver mail now
      </button>
    </div>
  )
}
