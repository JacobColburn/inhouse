import { Canvas, useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState, Suspense, type JSX } from 'react'
import { useGLTF } from '@react-three/drei'
import type { Group } from 'three'
import { ROOMS_PER_HOME } from '@shared/models'
import type { Persona } from '@shared/models'
import { useWorldStore } from '@renderer/state/worldStore'
import { ROBOT_URL, tintedRobotClone } from '@renderer/scene/robot'
import { INPUT, PANEL, TEXT_MUTED, TEXT_PRIMARY, TEXT_SECONDARY } from './theme'

/** Same swatches the auto-assigned agent colors are drawn from. */
const PALETTE = ['#e8a87c', '#7fb3d5', '#a3c9a8', '#c9a0dc', '#e5c07b', '#d58a8a']

const ACCESSORIES: Array<{ id: string; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'antenna', label: 'Antenna' },
  { id: 'cap', label: 'Cap' }
]

const BACKDROP: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(10, 8, 18, 0.6)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 50
}

function RotatingRobot({ color }: { color: string }): JSX.Element {
  const group = useRef<Group>(null)
  const { scene } = useGLTF(ROBOT_URL)
  const model = useMemo(() => tintedRobotClone(scene, color, 1.4), [scene, color])

  useFrame((_, dt) => {
    if (group.current) group.current.rotation.y += dt * 0.7
  })

  return (
    <group ref={group} position={[0, -0.7, 0]}>
      <primitive object={model} />
    </group>
  )
}

function RobotPreview({ color }: { color: string }): JSX.Element {
  return (
    <Canvas camera={{ position: [0, 0.9, 2.0], fov: 30 }} style={{ background: 'transparent' }}>
      <ambientLight intensity={0.8} />
      <directionalLight position={[2, 3, 2]} intensity={1.3} color="#ffe6c4" />
      <directionalLight position={[-2, 1, -1]} intensity={0.4} color="#a9c4e8" />
      <Suspense fallback={null}>
        <RotatingRobot color={color} />
      </Suspense>
    </Canvas>
  )
}

/** Create/customize a resident: name, color, persona, home/room, and (if supported) an accessory. */
export function ResidentModal(): JSX.Element | null {
  const agentId = useWorldStore((s) => s.residentModalAgentId)
  const agent = useWorldStore((s) => (agentId ? s.agents[agentId] : undefined))
  const homes = useWorldStore((s) => s.homes)
  const agents = useWorldStore((s) => s.agents)
  const close = useWorldStore((s) => s.closeResidentModal)

  const [name, setName] = useState('')
  const [color, setColor] = useState('#e8a87c')
  const [customHex, setCustomHex] = useState('')
  const [voice, setVoice] = useState('')
  const [quirks, setQuirks] = useState('')
  const [accessory, setAccessory] = useState('none')
  const [homeId, setHomeId] = useState<number | ''>('')
  const [regenerating, setRegenerating] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!agent) return
    setName(agent.name)
    setColor(agent.color)
    setCustomHex(agent.color)
    setVoice(agent.persona?.voice ?? '')
    setQuirks((agent.persona?.quirks ?? []).join('\n'))
    setAccessory(agent.accessory && agent.accessory !== 'none' ? agent.accessory : 'none')
    setHomeId(agent.homeId ?? '')
  }, [agent])

  if (!agentId || !agent) return null

  const homeList = Object.values(homes).sort((a, b) => a.streetSlot - b.streetSlot)
  const roomsUsed = (id: number): number =>
    Object.values(agents).filter((a) => a.homeId === id && a.roomSlot >= 0).length

  const regenerate = async (): Promise<void> => {
    setRegenerating(true)
    try {
      const persona: Persona | null = (await window.termispoof?.regeneratePersona?.(agentId)) ?? null
      if (persona) {
        setVoice(persona.voice)
        setQuirks(persona.quirks.join('\n'))
      }
    } finally {
      setRegenerating(false)
    }
  }

  const save = async (): Promise<void> => {
    setSaving(true)
    try {
      const quirkList = quirks
        .split('\n')
        .map((q) => q.trim())
        .filter(Boolean)
      await window.termispoof?.updateAgent?.(agentId, {
        name: name.trim() || agent.name,
        color,
        persona: { voice: voice.trim() || agent.persona?.voice || '', quirks: quirkList },
        accessory
      })
      if (homeId !== '' && homeId !== agent.homeId) {
        await window.termispoof?.moveAgent?.(agentId, homeId)
      }
      close()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={BACKDROP} onClick={() => close()}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          ...PANEL,
          width: 560,
          maxHeight: '82vh',
          overflowY: 'auto',
          padding: 24,
          color: TEXT_PRIMARY,
          fontFamily: 'system-ui, sans-serif',
          display: 'flex',
          gap: 20
        }}
      >
        <div style={{ width: 170, flexShrink: 0 }}>
          <div
            style={{
              width: 170,
              height: 170,
              borderRadius: 12,
              overflow: 'hidden',
              background: 'rgba(255,255,255,0.05)',
              border: '1px solid rgba(255,255,255,0.1)'
            }}
          >
            <RobotPreview color={color} />
          </div>
          <div style={{ fontSize: 11, color: TEXT_MUTED, marginTop: 8, textAlign: 'center' }}>
            live preview
          </div>
        </div>

        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 style={{ fontFamily: 'Georgia, serif', fontSize: 20, marginBottom: 16 }}>
            Customize {agent.name}
          </h2>

          <div style={{ fontSize: 12, color: TEXT_SECONDARY, marginBottom: 4 }}>Name</div>
          <input
            style={{ ...INPUT, width: '100%', marginBottom: 14 }}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          <div style={{ fontSize: 12, color: TEXT_SECONDARY, marginBottom: 6 }}>Color</div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 14 }}>
            {PALETTE.map((c) => (
              <button
                key={c}
                onClick={() => {
                  setColor(c)
                  setCustomHex(c)
                }}
                title={c}
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: '50%',
                  background: c,
                  border: color === c ? '2px solid #fff' : '1px solid rgba(255,255,255,0.3)',
                  cursor: 'pointer',
                  padding: 0
                }}
              />
            ))}
            <input
              style={{ ...INPUT, width: 90, padding: '4px 8px', marginLeft: 4 }}
              value={customHex}
              placeholder="#hex"
              onChange={(e) => {
                setCustomHex(e.target.value)
                if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) setColor(e.target.value)
              }}
            />
          </div>

          <div style={{ fontSize: 12, color: TEXT_SECONDARY, marginBottom: 6 }}>Persona</div>
          <textarea
            style={{ ...INPUT, width: '100%', height: 40, resize: 'vertical', marginBottom: 6 }}
            value={voice}
            placeholder="voice description"
            onChange={(e) => setVoice(e.target.value)}
          />
          <textarea
            style={{ ...INPUT, width: '100%', height: 54, resize: 'vertical', marginBottom: 6 }}
            value={quirks}
            placeholder="one quirk per line"
            onChange={(e) => setQuirks(e.target.value)}
          />
          <button
            className="ih-btn"
            style={{ marginBottom: 14 }}
            disabled={regenerating}
            onClick={() => void regenerate()}
          >
            {regenerating ? '…' : '✨ regenerate'}
          </button>

          <div style={{ fontSize: 12, color: TEXT_SECONDARY, marginBottom: 6 }}>Accessory</div>
          <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
            {ACCESSORIES.map((a) => (
              <button
                key={a.id}
                className="ih-btn"
                style={{
                  background: accessory === a.id ? 'rgba(255,255,255,0.2)' : undefined
                }}
                onClick={() => setAccessory(a.id)}
              >
                {a.label}
              </button>
            ))}
          </div>

          <div style={{ fontSize: 12, color: TEXT_SECONDARY, marginBottom: 6 }}>Home</div>
          <select
            style={{ ...INPUT, width: '100%', marginBottom: 18 }}
            value={homeId}
            onChange={(e) => setHomeId(e.target.value === '' ? '' : Number(e.target.value))}
          >
            <option value="">— unhoused —</option>
            {homeList.map((h) => (
              <option
                key={h.id}
                value={h.id}
                disabled={h.id !== agent.homeId && roomsUsed(h.id) >= ROOMS_PER_HOME}
              >
                {h.name}
                {h.id !== agent.homeId && roomsUsed(h.id) >= ROOMS_PER_HOME ? ' (full)' : ''}
              </option>
            ))}
          </select>

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
            <button className="ih-btn" onClick={() => close()}>
              Cancel
            </button>
            <button className="ih-btn" disabled={saving} onClick={() => void save()}>
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
