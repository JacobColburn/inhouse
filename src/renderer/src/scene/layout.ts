import type { Anchor, AnchorMap, Vec2 } from '@renderer/behavior/agentFsm'

/**
 * House geometry. The common room sits at the origin; agent rooms attach to
 * its north, east, and west sides. Furniture layout is authored once in
 * room-local space (door on the +z wall) and transformed per slot — and since
 * characters now live in WORLD space (so they can leave their rooms), all
 * anchors are pre-transformed into world coordinates per slot.
 */

export const COMMON_W = 12 // x extent
export const COMMON_D = 8 // z extent
export const ROOM_SIZE = 6
export const WALL_H = 1.5
export const WALL_T = 0.16
export const DOOR_W = 1.6

/** Waist-high wall (side/door walls, and every common-room wall). */
export const LOW_WALL_H = 0.62
/** Full-height wall (a room's back wall, which holds window + board). */
export const BACK_WALL_H = 2.3

export type WallKind = 'tall' | 'low'
export type WallMode = 'up' | 'cutaway' | 'down'

/**
 * Target fraction of full wall height for a given Sims-style wall mode.
 * 'up': full height. 'down': nearly flat (a sliver, so the wall never fully
 * vanishes). 'cutaway' (default): tall walls stay full height, waist-high
 * walls stay at their normal low height — i.e. today's look.
 */
export function wallHeightFraction(mode: WallMode, kind: WallKind): number {
  if (mode === 'up') return 1
  if (mode === 'down') return 0.03
  return kind === 'tall' ? 1 : LOW_WALL_H / BACK_WALL_H
}

export interface RoomSlotTransform {
  position: [number, number, number]
  rotationY: number
}

/** Where each agent-room slot sits relative to the house origin. */
export const ROOM_SLOTS: RoomSlotTransform[] = [
  // Slot 0: north — door faces south into the common room (no rotation)
  { position: [0, 0, -(COMMON_D / 2 + ROOM_SIZE / 2)], rotationY: 0 },
  // Slot 1: east — local +z door rotated to face west (-x)
  { position: [COMMON_W / 2 + ROOM_SIZE / 2, 0, 0], rotationY: -Math.PI / 2 },
  // Slot 2: west — local +z door rotated to face east (+x)
  { position: [-(COMMON_W / 2 + ROOM_SIZE / 2), 0, 0], rotationY: Math.PI / 2 }
]

export const MAX_RESIDENTS = ROOM_SLOTS.length

/** Zone ids: 0..2 = room slots, -1 = the common room. */
export const COMMON_ZONE = -1

/**
 * Room-local furniture anchors (6x6 room, center 0,0, door gap on +z wall).
 * `facing` is character yaw: 0 looks toward +z, PI looks toward -z.
 */
const LOCAL_ANCHORS: Record<string, { pos: Vec2; facing: number }> = {
  desk: { pos: { x: 0.9, z: -2.05 }, facing: Math.PI },
  board: { pos: { x: -1.2, z: -2.15 }, facing: Math.PI },
  window: { pos: { x: 2.1, z: -2.15 }, facing: Math.PI },
  bookshelf: { pos: { x: -2.15, z: -0.9 }, facing: -Math.PI / 2 },
  terminal: { pos: { x: -2.05, z: 1.7 }, facing: -Math.PI / 2 },
  bed: { pos: { x: 2.05, z: 1.3 }, facing: Math.PI / 2 },
  center: { pos: { x: 0.2, z: 0.4 }, facing: 0 }
}

/**
 * Sleeping: the robot stands here on the mattress and its lie-flat animation
 * lays the body back toward the pillow (local yaw 0 = facing away from it).
 */
const LOCAL_SLEEP = { x: 2.35, z: 2.1, y: 0.62 }

/** Door waypoints in room-local space: just inside and just outside the gap. */
const LOCAL_DOOR_IN: Vec2 = { x: 0, z: 2.35 }
const LOCAL_DOOR_OUT: Vec2 = { x: 0, z: 3.75 }

export function localToWorld(p: Vec2, slot: number): Vec2 {
  const t = ROOM_SLOTS[slot]
  const cos = Math.cos(t.rotationY)
  const sin = Math.sin(t.rotationY)
  return {
    x: t.position[0] + p.x * cos + p.z * sin,
    z: t.position[2] - p.x * sin + p.z * cos
  }
}

function worldAnchor(name: keyof typeof LOCAL_ANCHORS, slot: number): Anchor {
  const local = LOCAL_ANCHORS[name]
  return {
    pos: localToWorld(local.pos, slot),
    facing: local.facing + ROOM_SLOTS[slot].rotationY,
    zone: slot
  }
}

/** Shared common-room anchors (world space, zone COMMON_ZONE). */
const COMMON_ANCHORS: Partial<AnchorMap> = {
  sofa: { pos: { x: -0.55, z: 1.6 }, facing: Math.PI, zone: COMMON_ZONE },
  sofa2: { pos: { x: 0.55, z: 1.6 }, facing: Math.PI, zone: COMMON_ZONE },
  whiteboard: { pos: { x: -3.7, z: -1.3 }, facing: -2.36, zone: COMMON_ZONE },
  commons: { pos: { x: 0.4, z: -0.6 }, facing: 0, zone: COMMON_ZONE }
}

/** All anchors an agent in `slot` can walk to, in world coordinates. */
export function anchorsForSlot(slot: number): AnchorMap {
  return {
    desk: worldAnchor('desk', slot),
    board: worldAnchor('board', slot),
    window: worldAnchor('window', slot),
    bookshelf: worldAnchor('bookshelf', slot),
    terminal: worldAnchor('terminal', slot),
    bed: worldAnchor('bed', slot),
    center: worldAnchor('center', slot),
    ...(COMMON_ANCHORS as Pick<AnchorMap, 'sofa' | 'sofa2' | 'whiteboard' | 'commons'>)
  }
}

export interface SleepPose {
  x: number
  y: number
  z: number
  yaw: number
}

export function sleepPoseForSlot(slot: number): SleepPose {
  const p = localToWorld({ x: LOCAL_SLEEP.x, z: LOCAL_SLEEP.z }, slot)
  return { x: p.x, y: LOCAL_SLEEP.y, z: p.z, yaw: ROOM_SLOTS[slot].rotationY }
}

export function doorWaypoints(slot: number): { inside: Vec2; outside: Vec2 } {
  return {
    inside: localToWorld(LOCAL_DOOR_IN, slot),
    outside: localToWorld(LOCAL_DOOR_OUT, slot)
  }
}

/** Which zone a world point is in (a room slot, or the common room). */
export function zoneOf(p: Vec2): number {
  for (let slot = 0; slot < ROOM_SLOTS.length; slot++) {
    const t = ROOM_SLOTS[slot]
    const half = ROOM_SIZE / 2 + 0.5
    if (Math.abs(p.x - t.position[0]) <= half && Math.abs(p.z - t.position[2]) <= half) {
      return slot
    }
  }
  return COMMON_ZONE
}

/**
 * Waypoint route between two points, passing through door gaps as needed.
 * Handles room -> common, common -> room, and room -> other room via common.
 */
export function route(from: Vec2, to: Vec2): Vec2[] {
  const fromZone = zoneOf(from)
  const toZone = zoneOf(to)
  if (fromZone === toZone) return [to]

  const waypoints: Vec2[] = []
  if (fromZone !== COMMON_ZONE) {
    const door = doorWaypoints(fromZone)
    waypoints.push(door.inside, door.outside)
  }
  if (toZone !== COMMON_ZONE) {
    const door = doorWaypoints(toZone)
    waypoints.push(door.outside, door.inside)
  }
  waypoints.push(to)
  return waypoints
}
