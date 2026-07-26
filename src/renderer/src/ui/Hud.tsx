import { useEffect, useState, type JSX } from 'react'
import { useWorldStore } from '@renderer/state/worldStore'
import { allBrains } from '@renderer/behavior/brains'
import { expressionFor, type Expression } from '@renderer/behavior/mood'
import { GIFT_CATALOG } from '@shared/keepsakes'

const EXPR_GLYPH: Record<Expression, string> = {
  happy: '^‿^',
  content: '·‿·',
  neutral: '·_·',
  grumpy: '·︿·',
  upset: '>︿<'
}

interface CardInfo {
  phase: string
  expr: Expression
}

/** Light 2Hz poll of the non-reactive brains for the agent cards. */
function useBrainInfo(): Record<string, CardInfo> {
  const [info, setInfo] = useState<Record<string, CardInfo>>({})
  useEffect(() => {
    const tick = (): void => {
      const next: Record<string, CardInfo> = {}
      for (const [id, brain] of allBrains()) {
        next[id] = {
          phase: brain.phase,
          expr: expressionFor(brain.mood, brain.phase === 'sleeping')
        }
      }
      setInfo(next)
    }
    tick()
    const t = setInterval(tick, 500)
    return () => clearInterval(t)
  }, [])
  return info
}

function statusText(phase: string | undefined, activeSessions: number): string {
  if (!phase || phase === 'sleeping') return 'asleep'
  if (activeSessions > 0) return 'working'
  return 'around the house'
}

export function Hud({ homeId }: { homeId: number }): JSX.Element {
  const agents = useWorldStore((s) => s.agents)
  const feed = useWorldStore((s) => s.feed)
  const focusSlot = useWorldStore((s) => s.focusSlot)
  const setFocusSlot = useWorldStore((s) => s.setFocusSlot)
  const keepsakes = useWorldStore((s) => s.keepsakes)
  const brainInfo = useBrainInfo()
  const [giftingFor, setGiftingFor] = useState<string | null>(null)
  const canGift = typeof window.termispoof?.giveGift === 'function'

  const residents = Object.values(agents)
    .filter((a) => a.homeId === homeId && a.roomSlot >= 0)
    .sort((a, b) => a.roomSlot - b.roomSlot)
  const residentIds = new Set(residents.map((a) => a.id))
  const recent = feed.filter((f) => residentIds.has(f.agentId)).slice(-6)

  return (
    <>
      {/* agent cards */}
      <div
        style={{
          position: 'fixed',
          top: 10,
          right: 10,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          zIndex: 20,
          fontFamily: 'system-ui, sans-serif'
        }}
      >
        {residents.map((a) => {
          const info = brainInfo[a.id]
          return (
            <div
              key={a.id}
              onClick={() => setFocusSlot(focusSlot === a.roomSlot ? null : a.roomSlot)}
              onDoubleClick={() => {
                const name = window.prompt(`Rename ${a.name}?`, a.name)?.trim()
                if (!name) return
                useWorldStore.getState().patchAgent(a.id, { name })
                void window.termispoof?.renameAgent?.(a.id, name)
              }}
              title="click: focus room · double-click: rename"
              style={{
                background: 'rgba(18, 14, 30, 0.82)',
                border: `1px solid ${focusSlot === a.roomSlot ? a.color : 'rgba(255,255,255,0.12)'}`,
                borderRadius: 12,
                padding: '8px 12px',
                minWidth: 170,
                cursor: 'pointer',
                color: '#ece6d9'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: '50%',
                    background: a.color,
                    display: 'inline-block',
                    boxShadow: a.activeSessions > 0 ? `0 0 8px ${a.color}` : 'none'
                  }}
                />
                <span style={{ fontWeight: 600, fontSize: 13 }}>{a.name}</span>
                {a.activeSessions > 1 && (
                  <span style={{ fontSize: 10, color: '#9a8fb8' }}>×{a.activeSessions}</span>
                )}
                <span
                  style={{
                    marginLeft: 'auto',
                    fontSize: 12,
                    fontFamily: 'ui-monospace, monospace',
                    color: '#c3bbd6'
                  }}
                >
                  {EXPR_GLYPH[info?.expr ?? 'neutral']}
                </span>
              </div>
              <div style={{ fontSize: 11, color: '#9a92ab', marginTop: 3 }}>
                {statusText(info?.phase, a.activeSessions)}
                {a.model ? ` · ${a.model.replace(/^claude-/, '')}` : ''}
                {canGift && (
                  <span
                    onClick={(e) => {
                      e.stopPropagation()
                      setGiftingFor(giftingFor === a.id ? null : a.id)
                    }}
                    title="Give a gift"
                    style={{ float: 'right', cursor: 'pointer', opacity: 0.8 }}
                  >
                    🎁
                  </span>
                )}
              </div>
              {giftingFor === a.id && (
                <div
                  style={{ display: 'flex', gap: 4, marginTop: 6, flexWrap: 'wrap' }}
                  onClick={(e) => e.stopPropagation()}
                >
                  {GIFT_CATALOG.map((g) => {
                    const owned = (keepsakes[a.id] ?? []).some(
                      (k) => k.kind === `gift:${g.item}`
                    )
                    return (
                      <button
                        key={g.item}
                        disabled={owned}
                        onClick={() => {
                          void window.termispoof?.giveGift?.(a.id, g.item)
                          setGiftingFor(null)
                        }}
                        style={{
                          background: 'rgba(255,255,255,0.08)',
                          color: owned ? '#6a6480' : '#ece6d9',
                          border: '1px solid rgba(255,255,255,0.16)',
                          borderRadius: 6,
                          padding: '2px 8px',
                          fontSize: 11,
                          cursor: owned ? 'default' : 'pointer'
                        }}
                      >
                        {g.label}
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          )
        })}
      </div>

      {/* activity ticker */}
      <div
        style={{
          position: 'fixed',
          bottom: 12,
          left: 12,
          display: 'flex',
          flexDirection: 'column',
          gap: 3,
          zIndex: 20,
          fontFamily: 'ui-monospace, monospace',
          pointerEvents: 'none'
        }}
      >
        {recent.map((item, i) => (
          <div
            key={item.id}
            style={{
              fontSize: 11,
              color: '#d8d2c4',
              opacity: 0.25 + (0.75 * (i + 1)) / recent.length,
              textShadow: '0 1px 3px rgba(0,0,0,0.8)'
            }}
          >
            <span style={{ color: item.color, fontWeight: 700 }}>{item.agentName}</span>{' '}
            {item.text}
          </div>
        ))}
      </div>
    </>
  )
}
