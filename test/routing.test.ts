import { describe, expect, it } from 'vitest'
import {
  anchorsForSlot,
  COMMON_ZONE,
  doorWaypoints,
  route,
  sleepPoseForSlot,
  zoneOf
} from '../src/renderer/src/scene/layout'

describe('zones', () => {
  it('classifies points into rooms and the common area', () => {
    expect(zoneOf({ x: 0, z: -7 })).toBe(0) // north room center
    expect(zoneOf({ x: 9, z: 0 })).toBe(1) // east room center
    expect(zoneOf({ x: -9, z: 0 })).toBe(2) // west room center
    expect(zoneOf({ x: 0, z: 0 })).toBe(COMMON_ZONE)
    expect(zoneOf({ x: 0, z: 20 })).toBe(COMMON_ZONE) // outside = commons for routing
  })
})

describe('anchorsForSlot', () => {
  it('transforms room anchors into world space per slot', () => {
    const north = anchorsForSlot(0)
    // north room center is (0,-7); desk local (0.9,-2.05) -> world (0.9,-9.05)
    expect(north.desk.pos.x).toBeCloseTo(0.9)
    expect(north.desk.pos.z).toBeCloseTo(-9.05)
    expect(north.desk.zone).toBe(0)

    const east = anchorsForSlot(1)
    // east room center is (9,0); local (x,z) -> world (9 - z, x) for -90°
    expect(east.desk.pos.x).toBeCloseTo(9 - -2.05)
    expect(east.desk.pos.z).toBeCloseTo(0.9)
    expect(east.desk.zone).toBe(1)

    // shared common anchors are identical across slots
    expect(east.sofa.pos).toEqual(north.sofa.pos)
    expect(east.sofa.zone).toBe(COMMON_ZONE)
  })

  it('produces sleep poses on each slot bed', () => {
    const north = sleepPoseForSlot(0)
    expect(north.x).toBeCloseTo(2.35)
    expect(north.z).toBeCloseTo(-7 + 2.1)
    const east = sleepPoseForSlot(1)
    expect(zoneOf({ x: east.x, z: east.z })).toBe(1)
  })
})

describe('route', () => {
  it('goes direct within a zone', () => {
    const r = route({ x: 0.5, z: -6 }, { x: 2, z: -8 })
    expect(r).toEqual([{ x: 2, z: -8 }])
  })

  it('routes room -> common through the door gap', () => {
    const from = { x: 0.9, z: -9.05 } // north room desk
    const sofa = anchorsForSlot(0).sofa.pos
    const r = route(from, sofa)
    const door = doorWaypoints(0)
    expect(r).toEqual([door.inside, door.outside, sofa])
    // the door waypoints straddle the shared wall (z = -4)
    expect(door.inside.z).toBeLessThan(-4)
    expect(door.outside.z).toBeGreaterThan(-4)
  })

  it('routes common -> room through that room door', () => {
    const bed = anchorsForSlot(1).bed.pos
    const r = route({ x: 0, z: 0 }, bed)
    const door = doorWaypoints(1)
    expect(r).toEqual([door.outside, door.inside, bed])
  })

  it('routes room -> other room via both doors', () => {
    const from = anchorsForSlot(0).desk.pos
    const to = anchorsForSlot(2).bed.pos
    const r = route(from, to)
    expect(r).toHaveLength(5)
    expect(r[r.length - 1]).toEqual(to)
  })
})
