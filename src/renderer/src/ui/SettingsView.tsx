import { useEffect, useState, type JSX } from 'react'
import { ROOMS_PER_HOME } from '@shared/models'
import { toggleDemoDay, useWorldStore } from '@renderer/state/worldStore'
import { INPUT, TEXT_MUTED, TEXT_PRIMARY, TEXT_SECONDARY } from './theme'

const DEFAULT_WATCH_DIR = '~/.claude/projects'

/**
 * Settings: manage the street (create/rename homes), move agents between
 * homes, and app preferences. Plain page — no 3D here.
 */

const PANEL: React.CSSProperties = {
  background: 'rgba(255,255,255,0.04)',
  border: '1px solid rgba(255,255,255,0.1)',
  borderRadius: 14,
  padding: '18px 22px',
  marginBottom: 18
}

export function SettingsView(): JSX.Element {
  const homes = useWorldStore((s) => s.homes)
  const agents = useWorldStore((s) => s.agents)
  const demoPlaying = useWorldStore((s) => s.demoPlaying)
  const openResidentModal = useWorldStore((s) => s.openResidentModal)
  const [newHomeName, setNewHomeName] = useState('')
  const [newHomeDesign, setNewHomeDesign] = useState<'home' | 'office'>('home')
  const [settings, setSettings] = useState<Record<string, string>>({})
  const bridge = window.termispoof

  useEffect(() => {
    void bridge?.getSettings?.().then(setSettings)
  }, [bridge])

  const homeList = Object.values(homes).sort((a, b) => a.streetSlot - b.streetSlot)
  const agentList = Object.values(agents).sort((a, b) => a.name.localeCompare(b.name))

  const roomsUsed = (homeId: number): number =>
    agentList.filter((a) => a.homeId === homeId && a.roomSlot >= 0).length

  const updateSetting = (key: string, value: string): void => {
    setSettings((s) => ({ ...s, [key]: value }))
    void bridge?.setSetting?.(key, value)
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        overflowY: 'auto',
        background: 'linear-gradient(#241d3a, #322847)',
        color: TEXT_PRIMARY,
        fontFamily: 'system-ui, sans-serif',
        padding: '70px 0 40px'
      }}
    >
      <div style={{ maxWidth: 640, margin: '0 auto', padding: '0 20px' }}>
        <h1 style={{ fontFamily: 'Georgia, serif', fontSize: 26, marginBottom: 20 }}>
          Settings
        </h1>

        {/* ---- connect agents ---- */}
        <div style={PANEL}>
          <h2 style={{ fontSize: 15, marginBottom: 12, color: TEXT_SECONDARY }}>
            Connect agents
          </h2>
          <ol style={{ fontSize: 13, lineHeight: 1.7, paddingLeft: 18, marginBottom: 14 }}>
            <li>Point Inhouse at the folder your Claude Code projects live in.</li>
            <li>
              Run <code>claude</code> in any project on your machine.
            </li>
            <li>That agent&rsquo;s robot moves in automatically — no extra setup.</li>
          </ol>
          <div style={{ fontSize: 12, color: TEXT_MUTED, marginBottom: 14 }}>
            Watching:{' '}
            <span style={{ color: TEXT_PRIMARY }}>
              {settings['watchDir'] || DEFAULT_WATCH_DIR}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ fontSize: 13 }}>
              {agentList.length} agent{agentList.length === 1 ? '' : 's'} detected
            </span>
            <button
              className="ih-btn"
              style={{ marginLeft: 'auto' }}
              onClick={() => void toggleDemoDay()}
            >
              {demoPlaying ? '■ Stop demo' : '▶ Play a demo day'}
            </button>
          </div>
        </div>

        {/* ---- the street ---- */}
        <div style={PANEL}>
          <h2 style={{ fontSize: 15, marginBottom: 12, color: TEXT_SECONDARY }}>The street</h2>
          {homeList.map((h) => (
            <div
              key={h.id}
              style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}
            >
              <input
                style={{ ...INPUT, flex: 1 }}
                defaultValue={h.name}
                onBlur={(e) => {
                  const name = e.target.value.trim()
                  if (name && name !== h.name) void bridge?.renameHome?.(h.id, name)
                }}
              />
              <select
                style={{ ...INPUT, width: 100 }}
                value={h.design}
                onChange={(e) =>
                  void bridge?.setHomeDesign?.(h.id, e.target.value as 'home' | 'office')
                }
              >
                <option value="home">🏠 Home</option>
                <option value="office">🏢 Office</option>
              </select>
              <span style={{ fontSize: 12, color: TEXT_MUTED, width: 90 }}>
                {roomsUsed(h.id)}/{ROOMS_PER_HOME} rooms
              </span>
            </div>
          ))}
          <div style={{ display: 'flex', gap: 10, marginTop: 12 }}>
            <input
              style={{ ...INPUT, flex: 1 }}
              placeholder="New home name…"
              value={newHomeName}
              onChange={(e) => setNewHomeName(e.target.value)}
            />
            <select
              style={{ ...INPUT, width: 100 }}
              value={newHomeDesign}
              onChange={(e) => setNewHomeDesign(e.target.value as 'home' | 'office')}
            >
              <option value="home">🏠 Home</option>
              <option value="office">🏢 Office</option>
            </select>
            <button
              className="ih-btn"
              onClick={() => {
                if (!newHomeName.trim()) return
                void bridge?.createHome?.(newHomeName.trim(), newHomeDesign)
                setNewHomeName('')
              }}
            >
              + Build
            </button>
          </div>
        </div>

        {/* ---- residents ---- */}
        <div style={PANEL}>
          <h2 style={{ fontSize: 15, marginBottom: 4, color: TEXT_SECONDARY }}>Residents</h2>
          <div style={{ fontSize: 12, color: TEXT_MUTED, marginBottom: 12 }}>
            Agents are discovered from your real Claude Code projects. Choose who lives where.
          </div>
          {agentList.length === 0 && (
            <div style={{ fontSize: 13, fontStyle: 'italic', color: TEXT_MUTED }}>
              No agents discovered yet — run Claude Code in any project and its agent will
              show up here.
            </div>
          )}
          {agentList.map((a) => (
            <div
              key={a.id}
              style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}
            >
              <span
                style={{
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: a.color,
                  flexShrink: 0
                }}
              />
              <span style={{ width: 140, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {a.name}
              </span>
              <span
                style={{
                  flex: 1,
                  fontSize: 11,
                  color: TEXT_MUTED,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }}
                title={a.projectDir}
              >
                {a.projectDir}
              </span>
              <select
                style={{ ...INPUT, width: 160 }}
                value={a.homeId ?? ''}
                onChange={(e) => {
                  const v = e.target.value
                  void bridge?.moveAgent?.(a.id, v === '' ? null : Number(v))
                }}
              >
                <option value="">— unhoused —</option>
                {homeList.map((h) => (
                  <option
                    key={h.id}
                    value={h.id}
                    disabled={h.id !== a.homeId && roomsUsed(h.id) >= ROOMS_PER_HOME}
                  >
                    {h.name}
                    {h.id !== a.homeId && roomsUsed(h.id) >= ROOMS_PER_HOME ? ' (full)' : ''}
                  </option>
                ))}
              </select>
              <button className="ih-btn" onClick={() => openResidentModal(a.id)}>
                Customize
              </button>
            </div>
          ))}
        </div>

        {/* ---- preferences ---- */}
        <div style={PANEL}>
          <h2 style={{ fontSize: 15, marginBottom: 12, color: TEXT_SECONDARY }}>Preferences</h2>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <input
              type="checkbox"
              checked={settings['narration'] !== 'off'}
              onChange={(e) => updateSetting('narration', e.target.checked ? 'on' : 'off')}
            />
            <span style={{ fontSize: 13 }}>
              Journals &amp; letters (written by your agents via your Claude Code login)
            </span>
          </label>
          <div style={{ fontSize: 13, marginBottom: 6 }}>Watched transcripts folder</div>
          <input
            style={{ ...INPUT, width: '100%' }}
            placeholder="default: ~/.claude/projects"
            defaultValue={settings['watchDir'] ?? ''}
            onBlur={(e) => updateSetting('watchDir', e.target.value.trim())}
          />
          <div style={{ fontSize: 11, color: TEXT_MUTED, marginTop: 6 }}>
            Restart Inhouse to apply a changed folder.
          </div>
        </div>
      </div>
    </div>
  )
}
