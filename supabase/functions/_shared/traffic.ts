export type LaneChange = -1 | 1
export type Car = { lane: number; y: number }
export type Traffic = {
  tick: number; lane: number; lastChange: number; distance: number
  nextSpawn: number; seed: number; cars: Car[]; status: 'active' | 'lost' | 'finished'
}
export function createTraffic(seed: number): Traffic {
  return { tick: 0, lane: 1, lastChange: -5, distance: 0, nextSpawn: 35, seed, cars: [], status: 'active' }
}
export function stepTraffic(state: Traffic, change?: LaneChange): Traffic {
  if (state.status !== 'active') return state
  const tick = state.tick + 1
  const speed = Math.min(12, 4 + Math.floor(tick / 300))
  const lane = change && tick - state.lastChange >= 5 ? Math.max(0, Math.min(2, state.lane + change)) : state.lane
  let { seed, nextSpawn } = state
  const cars = state.cars.map(car => ({ ...car, y: car.y + speed })).filter(car => car.y < 780)
  if (tick === nextSpawn) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const first = seed % 3
    cars.push({ lane: first, y: -50 })
    if ((seed >>> 8) % 3 === 0) cars.push({ lane: (first + 1) % 3, y: -50 })
    nextSpawn += 35 + (seed >>> 16) % 26
  }
  const hit = cars.some(car => car.lane === lane && Math.abs(car.y - 605) < 68)
  return {
    tick, lane, lastChange: lane === state.lane ? state.lastChange : tick,
    distance: state.distance + speed, nextSpawn, seed, cars,
    status: hit ? 'lost' : tick >= 36_000 ? 'finished' : 'active',
  }
}
export type TrafficTurn = { tick: number; deltaLane: LaneChange }
export function replayTraffic(seed: number, inputs: readonly TrafficTurn[], terminalTick: number) {
  if (!Number.isInteger(terminalTick) || terminalTick < 1 || terminalTick > 36_000 || inputs.length > 7200) return null
  let state = createTraffic(seed)
  let index = 0
  for (let tick = 1; tick <= terminalTick; tick++) {
    const input = inputs[index]
    if (input && input.tick < tick) return null
    if (input?.tick === tick) {
      if ((input.deltaLane !== -1 && input.deltaLane !== 1) || tick - state.lastChange < 5 ||
        state.lane + input.deltaLane < 0 || state.lane + input.deltaLane > 2) return null
      index++
    }
    state = stepTraffic(state, input?.tick === tick ? input.deltaLane : undefined)
    if (state.status !== 'active') {
      return tick === terminalTick && index === inputs.length ? { score: Math.floor(state.distance / 10), minimumDurationMs: tick * 1000 / 30 } : null
    }
  }
  return null
}
