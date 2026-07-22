import { Canvas } from '@react-three/fiber'
import { Sky } from '@react-three/drei'
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing'
import React, { Suspense, useEffect, useState, type JSX, type ReactNode } from 'react'
import { ACESFilmicToneMapping } from 'three'
import { HAS_FULL_GPU } from './gpu'
import { House } from './scene/House'
import { Lighting } from './scene/Lighting'
import { CameraRig } from './scene/CameraRig'
import { Hud } from './ui/Hud'
import { Overlays } from './ui/Overlays'
import { DevPanel } from './ui/DevPanel'
import { useWorldStore } from './state/worldStore'
import { connectToMain } from './state/ingestClient'

/**
 * Dev nicety: if nothing real shows up shortly after launch, seed two demo
 * residents so there is always something alive to look at. Real agents get
 * first claim on the rooms.
 */
function seedDevAgents(): void {
  const store = useWorldStore.getState()
  if (Object.keys(store.agents).length > 0) return
  store.upsertAgent({
    id: 'dev-pixel',
    name: 'Pixel',
    color: '#e8a87c',
    projectDir: 'D:/Dev/pixel',
    roomSlot: 0,
    mood: 0.2,
    activeSessions: 0
  })
  store.upsertAgent({
    id: 'dev-gizmo',
    name: 'Gizmo',
    color: '#7fb3d5',
    projectDir: 'D:/Dev/gizmo',
    roomSlot: 1,
    mood: 0,
    activeSessions: 0
  })
}

if (import.meta.env.DEV) {
  // dev console access for debugging/automation
  ;(window as unknown as Record<string, unknown>).__world = useWorldStore
}

/** Nothing may white-screen the house: on any scene crash, remount once in safe mode. */
class SceneBoundary extends React.Component<
  { children: ReactNode; onCrash: () => void },
  { crashed: boolean }
> {
  state = { crashed: false }
  retries = 0
  static getDerivedStateFromError(): { crashed: boolean } {
    return { crashed: true }
  }
  componentDidCatch(err: unknown): void {
    console.error('[termispoof] scene crashed, entering safe mode:', err)
    this.props.onCrash()
    // retry once in safe mode; a second crash stays down instead of looping
    if (this.retries < 1) {
      this.retries++
      setTimeout(() => this.setState({ crashed: false }), 100)
    }
  }
  render(): ReactNode {
    if (this.state.crashed) {
      return (
        <div style={{ color: '#9a92ab', fontFamily: 'sans-serif', padding: 40 }}>
          The house hit a rendering error — restart the app (Ctrl+R).
        </div>
      )
    }
    return this.props.children
  }
}

export default function App(): JSX.Element {
  const setFocusSlot = useWorldStore((s) => s.setFocusSlot)
  const [safeMode, setSafeMode] = useState(false)
  const fx = HAS_FULL_GPU && !safeMode

  useEffect(() => {
    const disconnect = connectToMain()
    const seedTimer = import.meta.env.DEV ? window.setTimeout(seedDevAgents, 2500) : undefined
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      const { overlay, setOverlay } = useWorldStore.getState()
      if (overlay) setOverlay(null)
      else setFocusSlot(null)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.clearTimeout(seedTimer)
      disconnect()
    }
  }, [setFocusSlot])

  return (
    <div style={{ width: '100%', height: '100%' }}>
      <SceneBoundary onCrash={() => setSafeMode(true)}>
        <Canvas
          key={safeMode ? 'safe' : 'full'}
          shadows={!safeMode}
          camera={{ position: [0, 13.5, 15.5], fov: 35 }}
          gl={{
            toneMapping: ACESFilmicToneMapping,
            // dev only: keeps the drawing buffer readable for scene captures
            preserveDrawingBuffer: import.meta.env.DEV
          }}
        >
          {/* golden-hour sky; fog fades toward the warm horizon. The full
              atmospheric sky needs a real GPU — weak/software GL gets a flat
              warm backdrop instead of a lost context. */}
          {fx ? (
            <Sky sunPosition={[24, 7, 18]} turbidity={6} rayleigh={2.2} mieCoefficient={0.02} />
          ) : (
            <color attach="background" args={['#e8bd93']} />
          )}
          <fog attach="fog" args={['#e0b18f', 42, 110]} />
          <Lighting soft={fx} shadows={!safeMode} />
          <Suspense fallback={null}>
            <House />
          </Suspense>
          <CameraRig />
          {fx && (
            <EffectComposer>
              <Bloom luminanceThreshold={0.85} intensity={0.4} mipmapBlur />
              <Vignette offset={0.22} darkness={0.5} />
            </EffectComposer>
          )}
        </Canvas>
      </SceneBoundary>
      <Hud />
      <Overlays />
      {import.meta.env.DEV && <DevPanel />}
    </div>
  )
}
