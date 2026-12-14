import { expect, it } from 'vitest'
import { createTraffic, replayTraffic, stepTraffic } from '../../../supabase/functions/_shared/traffic'
it('replays a complete crash and rejects impossible actions', () => {
  const seed = 7
  let state = createTraffic(seed)
  while (state.status === 'active') state = stepTraffic(state)
  expect(state.status).toBe('lost')
  expect(replayTraffic(seed, [], state.tick)?.score).toBe(Math.floor(state.distance / 10))
  expect(replayTraffic(seed, [{ tick: 1, deltaLane: 1 }, { tick: 2, deltaLane: -1 }], state.tick)).toBeNull()
})
it('always spawns with a free lane and sufficient separation', () => {
  let state = createTraffic(7)
  for (let i = 0; i < 3000; i++) {
    state = stepTraffic({ ...state, status: 'active' })
    const row = state.cars.filter(car => car.y === -50)
    expect(row.length).toBeLessThan(3)
    if (row.length) expect(state.nextSpawn - state.tick).toBeGreaterThanOrEqual(35)
  }
})
