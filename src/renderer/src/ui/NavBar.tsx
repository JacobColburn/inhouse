import type { JSX } from 'react'
import { useWorldStore } from '@renderer/state/worldStore'
import { PANEL, TEXT_SECONDARY } from './theme'

export function NavBar(): JSX.Element {
  const view = useWorldStore((s) => s.view)
  const homes = useWorldStore((s) => s.homes)
  const setView = useWorldStore((s) => s.setView)
  const newResidentId = useWorldStore((s) => s.newResidentId)
  const openResidentModal = useWorldStore((s) => s.openResidentModal)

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
        ...PANEL,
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
        <button className="ih-btn" onClick={() => setView({ type: 'street' })}>
          ← Street
        </button>
      )}
      {homeName && (
        <span style={{ color: TEXT_SECONDARY, fontSize: 13, fontFamily: 'Georgia, serif' }}>
          {homeName}
        </span>
      )}
      <button
        className="ih-btn"
        style={{
          background: view.type === 'settings' ? 'rgba(255,255,255,0.18)' : undefined
        }}
        onClick={() =>
          setView(view.type === 'settings' ? { type: 'street' } : { type: 'settings' })
        }
      >
        ⚙ Settings
      </button>
      {newResidentId && (
        <button
          className="ih-btn"
          style={{ background: 'rgba(255,200,120,0.22)' }}
          onClick={() => openResidentModal(newResidentId)}
          title="A new agent just moved in — customize them"
        >
          📦 new resident
        </button>
      )}
    </div>
  )
}
