import { useEffect, useState, type JSX } from 'react'
import type { BoardPin, JournalEntry, Letter } from '@shared/models'
import { useWorldStore } from '@renderer/state/worldStore'

const BACKDROP: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(10, 8, 18, 0.55)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 40
}

const PIN_TINT: Record<string, string> = {
  idea: '#f6efc9',
  todo: '#d9e8f5',
  proud: '#f5ddd9',
  photo: '#ffffff'
}

const PIN_LABEL: Record<string, string> = {
  idea: 'idea',
  todo: 'to do',
  proud: 'proud of this',
  photo: 'snapshot'
}

function fmtDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  })
}

export function Overlays(): JSX.Element | null {
  const overlay = useWorldStore((s) => s.overlay)
  const setOverlay = useWorldStore((s) => s.setOverlay)
  const agent = useWorldStore((s) => (overlay ? s.agents[overlay.agentId] : undefined))

  const [entries, setEntries] = useState<JournalEntry[]>([])
  const [pins, setPins] = useState<BoardPin[]>([])
  const [letters, setLetters] = useState<Letter[]>([])
  const [loading, setLoading] = useState(false)
  const setMailUnread = useWorldStore((s) => s.setMailUnread)

  useEffect(() => {
    if (!overlay) return
    setLoading(true)
    const bridge = window.termispoof
    if (overlay.type === 'journal' && bridge?.getJournal) {
      void bridge.getJournal(overlay.agentId).then((rows) => {
        setEntries(rows)
        setLoading(false)
      })
    } else if (overlay.type === 'board' && bridge?.getBoard) {
      void bridge.getBoard(overlay.agentId).then((rows) => {
        setPins(rows)
        setLoading(false)
      })
    } else if (overlay.type === 'mail' && bridge?.getMail) {
      void bridge.getMail().then((rows) => {
        setLetters(rows)
        setLoading(false)
        // opening the mailbox lowers the flag
        void bridge.markMailRead?.()
        setMailUnread(0)
      })
    } else {
      setLoading(false)
    }
  }, [overlay, setMailUnread])

  if (!overlay) return null

  if (overlay.type === 'mail') {
    return (
      <div style={BACKDROP} onClick={() => setOverlay(null)}>
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            width: 460,
            maxHeight: '74vh',
            overflowY: 'auto',
            background: '#fdf8ec',
            borderRadius: 6,
            boxShadow: '0 24px 60px rgba(0,0,0,0.5)',
            padding: '26px 32px',
            fontFamily: 'Georgia, serif',
            color: '#3a2f26',
            borderTop: '10px solid #c94f4f'
          }}
        >
          <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 2 }}>Mailbox</div>
          <div style={{ fontSize: 12, color: '#8a7c6a', marginBottom: 18 }}>
            letters from the household
          </div>
          {loading && <div style={{ fontStyle: 'italic' }}>…</div>}
          {!loading && letters.length === 0 && (
            <div style={{ fontStyle: 'italic', color: '#8a7c6a' }}>
              Empty for now. After a few good work days, someone in the house will write to you.
            </div>
          )}
          {letters.map((letter) => (
            <div
              key={letter.id}
              style={{
                marginBottom: 22,
                paddingBottom: 18,
                borderBottom: '1px dashed #d8ccb8'
              }}
            >
              <div style={{ fontSize: 11, color: '#8a7c6a' }}>
                {fmtDate(letter.ts)} · from {letter.from}
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, margin: '2px 0 6px' }}>
                {letter.subject}
              </div>
              <div style={{ fontSize: 13.5, lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>
                {letter.body}
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (!agent) return null

  return (
    <div style={BACKDROP} onClick={() => setOverlay(null)}>
      {overlay.type === 'journal' ? (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            width: 460,
            maxHeight: '74vh',
            overflowY: 'auto',
            background: '#f6efdd',
            borderRadius: 6,
            boxShadow: '0 24px 60px rgba(0,0,0,0.5)',
            padding: '26px 32px',
            fontFamily: 'Georgia, serif',
            color: '#3a2f26',
            borderLeft: `6px solid ${agent.color}`
          }}
        >
          <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 2 }}>
            {agent.name}&rsquo;s journal
          </div>
          <div style={{ fontSize: 12, color: '#8a7c6a', marginBottom: 18 }}>
            written after each work day
          </div>
          {loading && <div style={{ fontStyle: 'italic' }}>…</div>}
          {!loading && entries.length === 0 && (
            <div style={{ fontStyle: 'italic', color: '#8a7c6a' }}>
              Nothing here yet. After a real work session winds down, {agent.name} will write
              about it.
            </div>
          )}
          {entries.map((entry) => (
            <div key={entry.id} style={{ marginBottom: 22 }}>
              <div style={{ fontSize: 11, color: '#8a7c6a' }}>{fmtDate(entry.ts)}</div>
              <div style={{ fontSize: 15, fontWeight: 700, margin: '2px 0 6px' }}>
                {entry.title}
              </div>
              <div style={{ fontSize: 13.5, lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>
                {entry.body}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            width: 560,
            maxHeight: '74vh',
            overflowY: 'auto',
            background: '#b98d5f',
            borderRadius: 10,
            boxShadow: '0 24px 60px rgba(0,0,0,0.5)',
            padding: 26,
            border: '10px solid #7c5b3a'
          }}
        >
          <div
            style={{
              fontFamily: 'system-ui, sans-serif',
              fontWeight: 700,
              color: '#f6efdd',
              marginBottom: 16,
              textShadow: '0 1px 2px rgba(0,0,0,0.4)'
            }}
          >
            {agent.name}&rsquo;s board
          </div>
          {!loading && pins.length === 0 && (
            <div style={{ fontStyle: 'italic', color: '#f0e4cf', fontFamily: 'Georgia, serif' }}>
              No pins yet — ideas and small victories end up here.
            </div>
          )}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14 }}>
            {pins.map((pin, i) => (
              <div
                key={pin.id}
                style={{
                  width: 150,
                  background: PIN_TINT[pin.kind] ?? '#fff',
                  transform: `rotate(${(((i * 37) % 7) - 3) * 0.9}deg)`,
                  padding: '16px 12px 12px',
                  boxShadow: '0 4px 10px rgba(0,0,0,0.3)',
                  fontFamily: 'Georgia, serif',
                  fontSize: 12.5,
                  color: '#3a2f26',
                  position: 'relative'
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    top: 5,
                    left: '50%',
                    width: 10,
                    height: 10,
                    borderRadius: '50%',
                    background: '#c94f4f',
                    transform: 'translateX(-50%)',
                    boxShadow: '0 1px 2px rgba(0,0,0,0.4)'
                  }}
                />
                <div style={{ fontSize: 9, textTransform: 'uppercase', letterSpacing: 1, color: '#8a7c6a', marginBottom: 4 }}>
                  {PIN_LABEL[pin.kind] ?? pin.kind}
                </div>
                {pin.text}
                <div style={{ fontSize: 9, color: '#8a7c6a', marginTop: 6 }}>{fmtDate(pin.ts)}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
