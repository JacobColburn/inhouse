import { useFrame } from '@react-three/fiber'
import { Html, useAnimations, useGLTF } from '@react-three/drei'
import { useEffect, useMemo, useRef, useState, type JSX } from 'react'
import {
  CylinderGeometry,
  Group,
  LoopOnce,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  type Object3D
} from 'three'
import type { AgentView } from '@shared/models'
import { getBrain } from '@renderer/behavior/brains'
import { stepBrain, type Brain, type BubbleKind } from '@renderer/behavior/agentFsm'
import { bucketFor } from '@renderer/behavior/coalescer'
import { stepMess } from '@renderer/behavior/mess'
import { useWorldStore } from '@renderer/state/worldStore'
import { anchorsForSlot, route, sleepPoseForSlot } from './layout'
import { ROBOT_URL, tintedRobotClone } from './robot'

/**
 * The resident character: the Quaternius animated robot (CC0), skeleton-
 * animated and tinted per agent. One adorable robot, many colors — every
 * agent recognizable at a glance.
 */

const CHAR_HEIGHT = 1.45
const HEAD_BONE_NAME = 'Head'

/** A small antenna: a thin mast with an emissive ball tip. */
function buildAntenna(): Object3D {
  const group = new Group()
  const mast = new Mesh(
    new CylinderGeometry(0.006, 0.008, 0.09, 6),
    new MeshStandardMaterial({ color: '#6d7a8a' })
  )
  mast.position.set(0, 0.16, 0)
  const tip = new Mesh(
    new SphereGeometry(0.016, 8, 6),
    new MeshStandardMaterial({ color: '#ffd27a', emissive: '#ffb347', emissiveIntensity: 0.8 })
  )
  tip.position.set(0, 0.21, 0)
  group.add(mast, tip)
  return group
}

/** A small rounded cap sitting on top of the head. */
function buildCap(): Object3D {
  const group = new Group()
  const cap = new Mesh(
    new SphereGeometry(0.11, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    new MeshStandardMaterial({ color: '#c94f4f', flatShading: true })
  )
  cap.position.set(0, 0.1, 0)
  group.add(cap)
  return group
}

function buildAccessory(kind: string | undefined): Object3D | null {
  if (kind === 'antenna') return buildAntenna()
  if (kind === 'cap') return buildCap()
  return null
}

const CLIP = (name: string): string => `RobotArmature|Robot_${name}`

/** Clips that play once and hold their final pose. */
const CLAMPED = new Set([CLIP('Death'), CLIP('Sitting'), CLIP('Standing')])

/** Which animation clip a brain state wants. */
function clipFor(brain: Brain, now: number): string {
  // A brief gesture (e.g. throwing paper at the bin) overrides the clip only —
  // phase and target keep going untouched underneath it.
  if (brain.gesture && now < brain.gesture.until) return CLIP('Punch')
  if (brain.phase === 'sleeping') return CLIP('Death') // flat on the mattress = deep sleep
  if (brain.phase === 'walking') return CLIP('Walking')
  if (brain.phase === 'waking') return CLIP('Standing')
  switch (brain.performance) {
    case 'type':
    case 'hack':
    case 'tinker':
    case 'lounge':
      return CLIP('Sitting')
    case 'frustrated':
      return CLIP('No')
    case 'celebrate':
      return CLIP('Dance')
    case 'wait':
      return CLIP('Wave') // waving for your attention
    case 'read':
    case 'rummage':
    case 'gaze':
    case 'putter':
    default:
      // a very happy robot sometimes just dances
      return brain.mood > 0.5 ? CLIP('Dance') : CLIP('Idle')
  }
}

/** Seated performances: how high the seat is and how far back to scoot. */
const SEATED: Record<string, { y: number; back: number }> = {
  type: { y: 0.34, back: 0.32 },
  hack: { y: 0.34, back: 0.32 },
  tinker: { y: 0.34, back: 0.32 },
  lounge: { y: 0.44, back: 0.55 }
}

export function AgentCharacter({ agent }: { agent: AgentView }): JSX.Element {
  const root = useRef<Group>(null)
  const inner = useRef<Group>(null)
  const book = useRef<Mesh>(null)
  const [bubble, setBubble] = useState<string | null>(null)
  const [bubbleKind, setBubbleKind] = useState<BubbleKind>('action')

  const { scene, animations } = useGLTF(ROBOT_URL)

  const model = useMemo(
    () => tintedRobotClone(scene, agent.color, CHAR_HEIGHT),
    [scene, agent.color]
  )

  useEffect(() => {
    if (import.meta.env.DEV) {
      const names: string[] = []
      model.traverse((o) => names.push(o.name))
      console.debug(`[inhouse] ${agent.id} robot node names:`, names)
    }
    const headBone = model.getObjectByName(HEAD_BONE_NAME)
    const accessory = headBone ? buildAccessory(agent.accessory) : null
    if (headBone && accessory) headBone.add(accessory)
    return () => {
      if (headBone && accessory) headBone.remove(accessory)
    }
  }, [model, agent.id, agent.accessory])

  const { actions, mixer } = useAnimations(animations, root)
  const currentClip = useRef('')

  useEffect(() => {
    const sleep = actions[CLIP('Death')]
    if (sleep) {
      sleep.setLoop(LoopOnce, 1)
      sleep.clampWhenFinished = true
      sleep.reset().play()
      // start already lying down, not mid-fall
      sleep.time = sleep.getClip().duration
      currentClip.current = CLIP('Death')
    }
  }, [actions])

  const anchors = useMemo(() => anchorsForSlot(agent.roomSlot), [agent.roomSlot])
  const sleepPose = useMemo(() => sleepPoseForSlot(agent.roomSlot), [agent.roomSlot])
  const lastMessAt = useRef(0)

  useFrame((_, dt) => {
    const brain = getBrain(agent.id, agent.roomSlot)
    const now = performance.now()
    stepBrain(brain, {
      now,
      dt: Math.min(dt, 0.1),
      bucket: bucketFor(agent.id),
      anchors,
      route,
      sessionActive: agent.activeSessions > 0
    })

    // --- ephemeral mess (FSM stays ignorant of this entirely) ---
    const store = useWorldStore.getState()
    const messResult = stepMess(
      { items: store.mess[agent.id] ?? [], lastMessAt: lastMessAt.current },
      {
        now,
        phase: brain.phase,
        performance: brain.performance,
        sessionActive: agent.activeSessions > 0,
        rand: Math.random
      }
    )
    if (messResult.clear && (store.mess[agent.id]?.length ?? 0) > 0) store.clearMess(agent.id)
    if (messResult.spawn) {
      lastMessAt.current = messResult.spawn.spawnedAt
      store.addMess(agent.id, messResult.spawn)
      if (messResult.throwGesture) brain.gesture = { name: 'throw', until: now + 900 }
    }

    const g = root.current
    const inn = inner.current
    if (!g || !inn) return

    const sleeping = brain.phase === 'sleeping'
    const seat = brain.phase === 'performing' ? SEATED[brain.performance ?? ''] : undefined

    // --- placement ---
    if (sleeping) {
      g.position.set(sleepPose.x, sleepPose.y, sleepPose.z)
      g.rotation.y = sleepPose.yaw
    } else if (seat) {
      const dx = Math.sin(brain.facing) * -seat.back
      const dz = Math.cos(brain.facing) * -seat.back
      g.position.set(brain.pos.x + dx, seat.y, brain.pos.z + dz)
      g.rotation.y = brain.facing
    } else {
      g.position.set(brain.pos.x, 0, brain.pos.z)
      g.rotation.y = brain.facing
    }
    inn.rotation.x = 0

    // --- animation ---
    const clip = clipFor(brain, now)
    if (clip !== currentClip.current && actions[clip]) {
      const wasGesturing = currentClip.current === CLIP('Punch')
      actions[currentClip.current]?.fadeOut(0.22)
      const next = actions[clip]!
      next.reset()
      if (CLAMPED.has(clip)) {
        next.setLoop(LoopOnce, 1)
        next.clampWhenFinished = true
      }
      // coming back from a gesture into Sitting: skip straight to the seated
      // pose instead of replaying the sit-down animation from the start
      if (clip === CLIP('Sitting') && wasGesturing) {
        next.time = next.getClip().duration
      }
      next.fadeIn(0.22).play()
      currentClip.current = clip
    }
    // mood shows in pace: grumpy robots drag, happy robots bounce
    mixer.timeScale = 1 + brain.mood * 0.15

    if (book.current) book.current.visible = brain.performance === 'read'

    const text = brain.bubble ?? null
    if (text !== bubble) setBubble(text)
    if (brain.bubbleKind !== bubbleKind) setBubbleKind(brain.bubbleKind)
  })

  return (
    <group ref={root}>
      <group ref={inner}>
        <primitive object={model} />
        {/* little book for reading, held in front */}
        <mesh ref={book} position={[0, 0.8, 0.32]} rotation={[0.5, 0, 0]} visible={false} castShadow>
          <boxGeometry args={[0.3, 0.045, 0.22]} />
          <meshStandardMaterial color="#8a4f3d" flatShading />
        </mesh>
        {/* soft color ring so you can tell whose room a guest is in at a glance */}
        <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.26, 0.34, 24]} />
          <meshBasicMaterial color={agent.color} transparent opacity={0.55} />
        </mesh>
      </group>
      {bubble &&
        (bubbleKind === 'thought' ? (
          <Html position={[0, 1.9, 0]} center distanceFactor={9} zIndexRange={[10, 0]}>
            <div style={{ position: 'relative' }}>
              <div
                style={{
                  background: 'rgba(240, 235, 220, 0.92)',
                  color: '#3a2f26',
                  padding: '5px 12px',
                  borderRadius: 16,
                  fontSize: 13,
                  fontFamily: 'Georgia, serif',
                  fontStyle: 'italic',
                  whiteSpace: 'nowrap',
                  pointerEvents: 'none',
                  border: '1px solid rgba(58,47,38,0.14)'
                }}
              >
                {bubble}
              </div>
              <div
                style={{
                  position: 'absolute',
                  left: 14,
                  top: '100%',
                  display: 'flex',
                  gap: 3,
                  marginTop: 3,
                  pointerEvents: 'none'
                }}
              >
                <span
                  style={{
                    width: 5,
                    height: 5,
                    borderRadius: '50%',
                    background: 'rgba(240, 235, 220, 0.85)'
                  }}
                />
                <span
                  style={{
                    width: 3,
                    height: 3,
                    borderRadius: '50%',
                    background: 'rgba(240, 235, 220, 0.7)',
                    marginTop: 1
                  }}
                />
              </div>
            </div>
          </Html>
        ) : (
          <Html position={[0, 1.9, 0]} center distanceFactor={9} zIndexRange={[10, 0]}>
            <div
              style={{
                background: 'rgba(20, 16, 32, 0.88)',
                color: '#f2ead8',
                padding: '4px 10px',
                borderRadius: 10,
                fontSize: 13,
                fontFamily: 'ui-monospace, monospace',
                whiteSpace: 'nowrap',
                pointerEvents: 'none',
                border: '1px solid rgba(255,255,255,0.14)'
              }}
            >
              {bubble}
            </div>
          </Html>
        ))}
    </group>
  )
}

useGLTF.preload(ROBOT_URL)
