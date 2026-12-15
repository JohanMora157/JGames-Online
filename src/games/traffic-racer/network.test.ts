import { expect, it } from 'vitest'
import { createTraffic } from '../../../supabase/functions/_shared/traffic'
import { packRace, parseRace } from './network'

it('shares the leading road once and still decodes old clients', () => {
  const shared = Array.from({ length: 18 }, (_, i) => ({ y: 22 + i * 26, lane: i % 3 }))
  const racers = Array.from({ length: 4 }, (_, i) => ({ ...createTraffic(i), tick: i * 30, distance: i * 150, cars: shared }))
  const frame = { racers, winner: null }
  const compact = packRace(frame)
  expect(JSON.stringify(compact).length).toBeLessThan(JSON.stringify(frame).length / 2)
  expect(parseRace(compact)?.racers[0].cars).toEqual(shared)
  expect(parseRace(frame)?.racers.map(racer => racer.tick)).toEqual([0, 30, 60, 90])
  expect(parseRace({ ...compact, winner: 4 })).toBeNull()
})
