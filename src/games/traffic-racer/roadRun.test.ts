import { expect, it } from 'vitest'
import { createRoadRun, reachableRoad, stepRoadRun } from '../../../supabase/functions/_shared/roadRun'
import type { LaneChange } from '../../../supabase/functions/_shared/traffic'

it('rejects overlapping rows with incompatible openings at full speed', () => {
  const cars = [{ lane: 0, y: 605, kind: 5 }, { lane: 1, y: 605, kind: 5 },
    { lane: 1, y: 493, kind: 5 }, { lane: 2, y: 493, kind: 5 }]
  expect(reachableRoad(3, 3000, cars, 2, 0)).toBe(false)
})

it('keeps a viable continuation across lanes, seeds and speed ranges', () => {
  for (const lanes of [3, 4, 5] as const) {
    for (const seed of [2, 71, 3_758_915_997]) {
      for (const tick of [0, 1500, 3500]) {
        let state = { ...createRoadRun(seed, lanes, 'city'), tick, nextSpawn: tick + 35 }
        for (let i = 0; i < 330; i++) {
          const moves: (LaneChange | undefined)[] = [undefined, -1, 1]
          const next = moves.map(move => stepRoadRun(state, move)).find(candidate =>
            !candidate.lost && reachableRoad(lanes, candidate.tick, candidate.cars, candidate.lane, candidate.cooldown))
          expect(next, `lanes=${lanes}, seed=${seed}, tick=${state.tick}`).toBeDefined()
          state = next!
        }
      }
    }
  }
})
