import type { JSX } from 'react'
import { useWorldStore } from '@renderer/state/worldStore'

const BTN: React.CSSProperties = {
  background: 'rgba(255,255,255,0.08)',
  color: '#ece6d9',
  border: '1px solid rgba(255,255,255,0.16)',
  borderRadius: 8,
  padding: '5px 12px',
  fontSize: 12.5,
  cursor: 'pointer',
  fontFamily: 'system-ui, sans-serif'
}

export function NavBar(): JSX.Element {
  const view = useWorldStore((s) => s.view)
  const homes = useWorldStore((s) => s.homes)
  const setView = useWorldStore((s) => s.setView)

  const homeName =
    view.type === 'home' ? homes[view.homeId]?.name ?? 'Home' : null

  return (
    <div
      style={{
        position: 'fixed',
        top: 10,
        left: '50%',
        transform: 'translateX(-50%)',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        zIndex: 30,
        background: 'rgba(18, 14, 30, 0.82)',
        border: '1px solid rgba(255,255,255,0.12)',
        borderRadius: 12,
        padding: '6px 10px'
      }}
    >
      <span
        onClick={() => setView({ type: 'street' })}
        style={{
          color: '#f2ead8',
          fontFamily: 'Georgia, serif',
          fontWeight: 700,
          fontSize: 15,
          cursor: 'pointer',
          padding: '0 6px'
        }}
        title="Back to the street"
      >
        ⌂ inhouse
      </span>
      {view.type !== 'street' && (
        <button style={BTN} onClick={() => setView({ type: 'street' })}>
          ← Street
        </button>
      )}
      {homeName && (
        <span style={{ color: '#c3bbd6', fontSize: 13, fontFamily: 'Georgia, serif' }}>
          {homeName}
        </span>
      )}
      <button
        style={{
          ...BTN,
          background:
            view.type === 'settings' ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.08)'
        }}
        onClick={() =>
          setView(view.type === 'settings' ? { type: 'street' } : { type: 'settings' })
        }
      >
        ⚙ Settings
      </button>
    </div>
  )
}
