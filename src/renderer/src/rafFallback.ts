/**
 * Dev-only: some embedded/headless surfaces suspend requestAnimationFrame,
 * which freezes the whole R3F frameloop. Race native rAF against a 50ms
 * timer — native wins when the surface is visible (full fps), the timer
 * keeps things alive (~20fps) when rAF is suspended.
 */
export function installRafFallback(): void {
  const nativeRaf = window.requestAnimationFrame.bind(window)
  const nativeCancel = window.cancelAnimationFrame.bind(window)
  let nextId = 1
  const active = new Map<number, { rafId: number; timerId: number }>()

  window.requestAnimationFrame = (cb: FrameRequestCallback): number => {
    const id = nextId++
    const fire = (t: number): void => {
      const handles = active.get(id)
      if (!handles) return
      active.delete(id)
      nativeCancel(handles.rafId)
      clearTimeout(handles.timerId)
      cb(t)
    }
    const rafId = nativeRaf(fire)
    const timerId = window.setTimeout(() => fire(performance.now()), 50)
    active.set(id, { rafId, timerId })
    return id
  }

  window.cancelAnimationFrame = (id: number): void => {
    const handles = active.get(id)
    if (!handles) return
    active.delete(id)
    nativeCancel(handles.rafId)
    clearTimeout(handles.timerId)
  }
}
