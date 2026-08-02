import { Canvas } from '@react-three/fiber'
import { Environment, Lightformer, Sky } from '@react-three/drei'
import { Bloom, EffectComposer, N8AO, Vignette } from '@react-three/postprocessing'
import React, { Suspense, useEffect, useState, type JSX, type ReactNode } from 'react'
import { ACESFilmicToneMapping } from 'three'
import { HAS_FULL_GPU } from './gpu'
import { House } from './scene/House'
import { StreetScene } from './scene/StreetScene'
import { Lighting } from './scene/Lighting'
import { CameraRig } from './scene/CameraRig'
import { NavBar } from './ui/NavBar'
import { Hud } from './ui/Hud'
import { Overlays } from './ui/Overlays'
import { SettingsView } from './ui/SettingsView'
import { DevPanel } from './ui/DevPanel'
import { EmptyState } from './ui/EmptyState'
import { ResidentModal } from './ui/ResidentModal'
import { useWorldStore } from './state/worldStore'
import { connectToMain } from './state/ingestClient'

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
    console.error('[inhouse] scene crashed, entering safe mode:', err)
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
          The neighborhood hit a rendering error — restart the app (Ctrl+R).
        </div>
      )
    }
    return this.props.children
  }
}

/**
 * Dev nicety for bridge-less environments (plain browser): seed a home with
 * two demo residents so there is always something alive to look at.
 */
function seedDevAgents(): void {
  const store = useWorldStore.getState()
  if (Object.keys(store.agents).length > 0 || Object.keys(store.homes).length > 0) return
  store.setHomes([{ id: 1, name: 'The First House', design: 'home', streetSlot: 0 }])
  store.upsertAgent({
    id: 'dev-pixel',
    name: 'Pixel',
    color: '#e8a87c',
    projectDir: 'D:/Dev/pixel',
    homeId: 1,
    roomSlot: 0,
    mood: 0.2,
    activeSessions: 0
  })
  store.upsertAgent({
    id: 'dev-gizmo',
    name: 'Gizmo',
    color: '#7fb3d5',
    projectDir: 'D:/Dev/gizmo',
    homeId: 1,
    roomSlot: 1,
    mood: 0,
    activeSessions: 0
  })
}

/** Shared canvas environment for both 3D views. */
function SceneFrame({
  children,
  safeMode,
  onCrash,
  frameKey
}: {
  children: ReactNode
  safeMode: boolean
  onCrash: () => void
  frameKey: string
}): JSX.Element {
  const fx = HAS_FULL_GPU && !safeMode
  return (
    <SceneBoundary onCrash={onCrash}>
      <Canvas
        key={frameKey + (safeMode ? ':safe' : ':full')}
        shadows={!safeMode}
        camera={{ position: [0, 13.5, 15.5], fov: 35 }}
        gl={{
          toneMapping: ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
          // dev only: keeps the drawing buffer readable for scene captures
          preserveDrawingBuffer: import.meta.env.DEV
        }}
      >
        {fx ? (
          <Sky sunPosition={[24, 7, 18]} turbidity={6} rayleigh={2.2} mieCoefficient={0.02} />
        ) : (
          <color attach="background" args={['#e8bd93']} />
        )}
        <fog attach="fog" args={['#e0b18f', 42, 110]} />
        <Lighting soft={fx} shadows={!safeMode} />
        {fx && (
          <Environment resolution={64} background={false}>
            <Lightformer form="rect" color="#ffdcae" intensity={2.2} scale={[8, 4, 1]} position={[6, 5, 4]} target={[0, 0, 0]} />
            <Lightformer form="rect" color="#a9c4e8" intensity={0.8} scale={[6, 6, 1]} position={[-8, 3, -4]} target={[0, 0, 0]} />
            <Lightformer form="ring" color="#fff3dd" intensity={1.2} scale={[14, 14, 1]} position={[0, 0.1, 0]} rotation={[Math.PI / 2, 0, 0]} />
          </Environment>
        )}
        <Suspense fallback={null}>{children}</Suspense>
        {fx && (
          <EffectComposer multisampling={4}>
            <N8AO aoRadius={0.6} intensity={1.4} distanceFalloff={1} quality="medium" />
            <Bloom luminanceThreshold={0.85} intensity={0.4} mipmapBlur />
            <Vignette offset={0.22} darkness={0.5} />
          </EffectComposer>
        )}
      </Canvas>
    </SceneBoundary>
  )
}

export default function App(): JSX.Element {
  const view = useWorldStore((s) => s.view)
  const agents = useWorldStore((s) => s.agents)
  const [safeMode, setSafeMode] = useState(false)
  const noResidents = Object.keys(agents).length === 0

  useEffect(() => {
    const disconnect = connectToMain()
    const seedTimer = import.meta.env.DEV ? window.setTimeout(seedDevAgents, 2500) : undefined
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      const s = useWorldStore.getState()
      if (s.overlay) s.setOverlay(null)
      else if (s.focusSlot !== null) s.setFocusSlot(null)
      else if (s.view.type !== 'street') s.setView({ type: 'street' })
    }
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.clearTimeout(seedTimer)
      disconnect()
    }
  }, [])

  return (
    <div style={{ width: '100%', height: '100%' }}>
      {view.type === 'street' && (
        <>
          <SceneFrame frameKey="street" safeMode={safeMode} onCrash={() => setSafeMode(true)}>
            <StreetScene />
          </SceneFrame>
          {noResidents && <EmptyState />}
        </>
      )}
      {view.type === 'home' && (
        <>
          <SceneFrame
            frameKey={`home-${view.homeId}`}
            safeMode={safeMode}
            onCrash={() => setSafeMode(true)}
          >
            <House homeId={view.homeId} />
            <CameraRig />
          </SceneFrame>
          <Hud homeId={view.homeId} />
          <Overlays />
          {import.meta.env.DEV && <DevPanel />}
        </>
      )}
      {view.type === 'settings' && <SettingsView />}
      <ResidentModal />
      <NavBar />
    </div>
  )
}
