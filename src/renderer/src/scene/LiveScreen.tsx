import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, type JSX } from 'react'
import { CanvasTexture, SRGBColorSpace } from 'three'
import { useWorldStore } from '@renderer/state/worldStore'

/**
 * A screen that is actually on: renders the agent's real recent activity as
 * scrolling terminal text. This is the thing static 3D scenes can't do —
 * the monitor in the room is a live window into the agent's work.
 */

const STYLES = {
  monitor: { bg: '#071007', dim: '#0a0f0a', text: '#39d353', glow: '#1d3a22' },
  crt: { bg: '#140d02', dim: '#0f0a04', text: '#ffb000', glow: '#3a2a10' }
} as const

interface Props {
  agentId: string
  variant?: keyof typeof STYLES
  width: number
  height: number
  position?: [number, number, number]
}

export function LiveScreen({
  agentId,
  variant = 'monitor',
  width,
  height,
  position
}: Props): JSX.Element {
  const style = STYLES[variant]

  const { ctx, tex, canvas } = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 168
    const ctx = canvas.getContext('2d')!
    const tex = new CanvasTexture(canvas)
    tex.colorSpace = SRGBColorSpace
    return { ctx, tex, canvas }
  }, [])

  const last = useRef({ feedId: -2, blink: false, active: false, t: -1 })

  useFrame(({ clock }) => {
    if (clock.elapsedTime - last.current.t < 0.25) return
    last.current.t = clock.elapsedTime

    const s = useWorldStore.getState()
    const lines = s.feed.filter((f) => f.agentId === agentId).slice(-6)
    const active = (s.agents[agentId]?.activeSessions ?? 0) > 0
    const blink = Math.floor(clock.elapsedTime * 1.6) % 2 === 0
    const feedId = lines.length ? lines[lines.length - 1].id : -1
    if (
      feedId === last.current.feedId &&
      blink === last.current.blink &&
      active === last.current.active
    ) {
      return
    }
    last.current.feedId = feedId
    last.current.blink = blink
    last.current.active = active

    const w = canvas.width
    const h = canvas.height
    ctx.fillStyle = active ? style.bg : style.dim
    ctx.fillRect(0, 0, w, h)

    if (active || lines.length > 0) {
      ctx.font = '13px ui-monospace, Consolas, monospace'
      ctx.fillStyle = style.text
      ctx.globalAlpha = active ? 1 : 0.35
      lines.forEach((line, i) => {
        const text = `▸ ${line.text.replace(/^is /, '')}`.slice(0, 30)
        ctx.fillText(text, 10, 26 + i * 20)
      })
      // prompt with blinking cursor on the next line
      const promptY = 26 + lines.length * 20
      if (promptY < h - 8) {
        ctx.fillText('$', 10, promptY)
        if (blink && active) ctx.fillRect(24, promptY - 11, 8, 13)
      }
      ctx.globalAlpha = 1
    }

    // scanlines sell the screen-ness
    ctx.fillStyle = 'rgba(0,0,0,0.22)'
    for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1)
    // soft vignette corners
    ctx.fillStyle = style.glow
    ctx.globalAlpha = 0.12
    ctx.fillRect(0, 0, w, 4)
    ctx.fillRect(0, h - 4, w, 4)
    ctx.globalAlpha = 1

    tex.needsUpdate = true
  })

  return (
    <mesh position={position}>
      <planeGeometry args={[width, height]} />
      <meshBasicMaterial map={tex} toneMapped={false} />
    </mesh>
  )
}
