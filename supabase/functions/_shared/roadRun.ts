import type { LaneChange, Traffic } from './traffic'

export const roadNames = { highway: 'Autopista', city: 'Ciudad', desert: 'Desierto', rural: 'Ruta rural' }
export type Road = keyof typeof roadNames
export const vehicles = [
  { name: 'Auto', width: 48, length: 70, drift: 0, color: 0x76adff },
  { name: 'Deportivo', width: 44, length: 60, drift: 1, color: 0xff7992 },
  { name: 'Camioneta', width: 54, length: 78, drift: 0, color: 0x75f4a9 },
  { name: 'Furgoneta', width: 56, length: 92, drift: 1, color: 0xc4abff },
  { name: 'Camión', width: 62, length: 110, drift: 0, color: 0xf9ab55 },
  { name: 'Autobús', width: 62, length: 126, drift: 0, color: 0xf1d763 },
] as const

export type RoadCar = { lane: number; y: number; kind: number }
export type RoadRun = {
  tick: number; lane: number; cooldown: number; distance: number; seed: number
  nextSpawn: number; lanes: number; road: Road; cars: RoadCar[]; lost: boolean
}
const cooldownTicks = 5
const playerY = 605
const speedAt = (tick: number) => Math.min(12, 4 + Math.floor(tick / 300))
const hit = (car: RoadCar) => Math.abs(car.y - playerY) < (vehicles[car.kind].length + 72) / 2
const advance = (car: RoadCar, speed: number) => ({ ...car, y: car.y + speed - vehicles[car.kind].drift })

export function createRoadRun(seed: number, lanes: 3 | 4 | 5, road: Road): RoadRun {
  return { tick: 0, lane: Math.floor(lanes / 2), cooldown: 0, distance: 0, seed, nextSpawn: 35, lanes, road, cars: [], lost: false }
}

// A bit per lane in each cooldown bucket. Waiting and changing lanes use the same discrete rules as the game.
export function reachableRoad(lanes: number, tick: number, cars: readonly RoadCar[], lane: number, cooldown: number, halfCollision?: number) {
  let frontier = new Uint32Array(cooldownTicks)
  let next = new Uint32Array(cooldownTicks)
  const roadMask = (1 << lanes) - 1
  frontier[cooldown] = 1 << lane
  let traffic = [...cars]
  while (traffic.length) {
    let blocked = 0
    const speed = speedAt(++tick)
    traffic = traffic.map(car => advance(car, speed)).filter(car => car.y < 720)
    for (const car of traffic) if (halfCollision === undefined ? hit(car) : Math.abs(car.y - playerY) < halfCollision) blocked |= 1 << car.lane
    const open = roadMask & ~blocked
    next.fill(0)
    for (let remaining = 0; remaining < cooldownTicks; remaining++) {
      next[Math.max(0, remaining - 1)] |= frontier[remaining] & open
    }
    next[cooldownTicks - 1] |= ((frontier[0] << 1) | (frontier[0] >> 1)) & open
    if (!next.some(Boolean)) return false
    ;[frontier, next] = [next, frontier]
  }
  return true
}

export function stepRoadRun(state: RoadRun, change?: LaneChange): RoadRun {
  if (state.lost) return state
  const tick = state.tick + 1
  const speed = speedAt(tick)
  const target = state.lane + (change ?? 0)
  const turning = change !== undefined && state.cooldown === 0 && target >= 0 && target < state.lanes
  const lane = turning ? target : state.lane
  const cooldown = turning ? cooldownTicks - 1 : Math.max(0, state.cooldown - 1)
  let cars = state.cars.map(car => advance(car, speed)).filter(car => car.y < 720)
  const lost = cars.some(car => car.lane === lane && hit(car))
  let { seed, nextSpawn } = state
  if (!lost && tick === nextSpawn) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const count = 1 + ((seed >>> 16) % Math.min(state.lanes, 2 + Math.floor(tick / 900)))
    for (let attempt = 0; attempt < state.lanes; attempt++) {
      const row = Array.from({ length: count }, (_, index): RoadCar => ({
        lane: (seed + attempt + index) % state.lanes,
        y: -70,
        kind: ((seed >>> (index * 4)) + index) % vehicles.length,
      }))
      const candidate = [...cars, ...row]
      if (!reachableRoad(state.lanes, tick, candidate, lane, cooldown)) continue
      cars = candidate
      break
    }
    nextSpawn += Math.max(24, 46 - Math.floor(tick / 450)) + ((seed >>> 24) % 12)
  }
  return { ...state, tick, lane, cooldown, distance: state.distance + speed, seed, nextSpawn, cars, lost }
}

// All live racers share one generated row. Reject it for everyone if it removes a previously reachable path.
export function keepFairSharedRow(racers: Traffic[]): Traffic[] {
  const leader = racers.find(racer => racer.status === 'active' && racer.cars.some(car => car.y === -50))
  if (!leader) return racers
  const current = leader.cars.map(car => ({ ...car, kind: 0 }))
  const previous = current.filter(car => car.y !== -50)
  const unsafe = racers.some(racer => {
    if (racer.status !== 'active' || racer.tick !== leader.tick) return false
    const cooldown = Math.max(0, cooldownTicks - 1 - (racer.tick - racer.lastChange))
    return !reachableRoad(3, leader.tick, current, racer.lane, cooldown, 68) &&
      reachableRoad(3, leader.tick, previous, racer.lane, cooldown, 68)
  })
  return unsafe ? racers.map(racer => racer.tick === leader.tick
    ? { ...racer, cars: racer.cars.filter(car => car.y !== -50) } : racer) : racers
}
