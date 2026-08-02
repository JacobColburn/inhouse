import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'

/**
 * Seeded procedural canvas textures, same technique as Outdoors' grassTexture:
 * a small tileable canvas, deterministic PRNG, repeated across the surface.
 */

function makeRand(seed: number): () => number {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

function finish(canvas: HTMLCanvasElement, repeat: number): CanvasTexture {
  const tex = new CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.repeat.set(repeat, repeat)
  tex.colorSpace = SRGBColorSpace
  return tex
}

/** Wood plank floor — for 'home' interiors. */
export function woodFloorTexture(): CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const rand = makeRand(101)

  ctx.fillStyle = '#c9a276'
  ctx.fillRect(0, 0, size, size)

  const plankW = size / 4
  for (let i = 0; i < 4; i++) {
    const tone = 0.9 + rand() * 0.2
    ctx.fillStyle = `rgba(${Math.floor(120 * tone)}, ${Math.floor(88 * tone)}, ${Math.floor(56 * tone)}, 0.35)`
    ctx.fillRect(i * plankW, 0, plankW, size)
    // plank seam
    ctx.fillStyle = 'rgba(60,42,26,0.4)'
    ctx.fillRect(i * plankW, 0, 2, size)
    // grain streaks
    for (let g = 0; g < 10; g++) {
      const gx = i * plankW + rand() * plankW
      const gy = rand() * size
      const glen = 14 + rand() * 26
      ctx.strokeStyle = `rgba(70,48,28,${0.05 + rand() * 0.08})`
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(gx, gy)
      ctx.lineTo(gx, gy + glen)
      ctx.stroke()
    }
  }

  return finish(canvas, 6)
}

/** Low, subtle carpet stipple — for 'office' interiors. */
export function carpetTexture(): CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const rand = makeRand(211)

  ctx.fillStyle = '#9aa4b0'
  ctx.fillRect(0, 0, size, size)

  for (let i = 0; i < 900; i++) {
    const v = rand()
    const shade = Math.floor(120 + v * 60)
    ctx.fillStyle = `rgba(${shade},${shade + 4},${shade + 10},${0.12 + rand() * 0.1})`
    ctx.fillRect(rand() * size, rand() * size, 1, 1)
  }

  return finish(canvas, 20)
}

/** Faint plaster grain — for tall back walls. */
export function plasterTexture(): CanvasTexture {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const rand = makeRand(307)

  ctx.fillStyle = '#e8ddc4'
  ctx.fillRect(0, 0, size, size)

  for (let i = 0; i < 500; i++) {
    const r = 3 + rand() * 8
    const shade = 210 + Math.floor(rand() * 30)
    ctx.fillStyle = `rgba(${shade},${shade - 8},${shade - 24},${0.03 + rand() * 0.05})`
    ctx.beginPath()
    ctx.ellipse(rand() * size, rand() * size, r, r * (0.6 + rand() * 0.4), rand() * Math.PI, 0, Math.PI * 2)
    ctx.fill()
  }

  return finish(canvas, 4)
}
