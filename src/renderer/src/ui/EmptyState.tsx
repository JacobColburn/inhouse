import type { JSX } from 'react'
import { toggleDemoDay, useWorldStore } from '@renderer/state/worldStore'
import { PANEL, TEXT_MUTED, TEXT_PRIMARY } from './theme'

/** The street's empty state: no homes have any residents yet. */
export function EmptyState(): JSX.Element {
  const demoPlaying = useWorldStore((s) => s.demoPlaying)
  const setView = useWorldStore((s) => s.setView)

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 15,
        pointerEvents: 'none'
      }}
    >
      <div
        className="ih-panel"
        style={{
          ...PANEL,
          padding: '32px 38px',
          maxWidth: 420,
          textAlign: 'center',
          color: TEXT_PRIMARY,
          fontFamily: 'system-ui, sans-serif',
          pointerEvents: 'auto'
        }}
      >
        <div style={{ fontFamily: 'Georgia, serif', fontSize: 22, marginBottom: 10 }}>
          Give your agents a home
        </div>
        <div style={{ fontSize: 13.5, color: TEXT_MUTED, lineHeight: 1.5, marginBottom: 22 }}>
          Run claude in any project — your agent moves in automatically.
        </div>
        <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
          <button className="ih-btn" onClick={() => setView({ type: 'settings' })}>
            Connect agents
          </button>
          <button className="ih-btn" onClick={() => void toggleDemoDay()}>
            {demoPlaying ? '■ Stop demo' : '▶ Play a demo day'}
          </button>
        </div>
      </div>
    </div>
  )
}
