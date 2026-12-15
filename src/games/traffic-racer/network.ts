import { record, within } from '../core/useMatchSync'
import type { Car, Traffic } from '../../../supabase/functions/_shared/traffic'
export type TrafficFrame = { racers: Traffic[]; winner: number | null }

export function parseLane(value: unknown) { return within(value, 0, 2) && Number.isInteger(value) ? value : null }

export function packRace(frame: TrafficFrame) {
  const road = frame.racers.reduce((latest, racer) => racer.tick > latest.tick ? racer : latest)
  return {
    cars: road.cars,
    racers: frame.racers.map(racer => ({ lane: racer.lane, tick: racer.tick, distance: racer.distance, status: racer.status })),
    winner: frame.winner,
  }
}
function parseCars(value: unknown): Car[] | null {
  if (!Array.isArray(value) || value.length >= 35 || !value.every(car => {
    const item = record(car)
    return item && parseLane(item.lane) !== null && within(item.y, -100, 800)
  })) return null
  return value
}

export function parseRace(value: unknown): TrafficFrame | null {
  const frame = record(value)
  if (!frame || !Array.isArray(frame.racers) || frame.racers.length < 2 || frame.racers.length > 4 ||
    (frame.winner !== null && !within(frame.winner, -1, frame.racers.length - 1))) return null
  const commonCars = parseCars(frame.cars)
  const racers: Traffic[] = []
  for (const racer of frame.racers) {
    const row = record(racer)
    if (!row || !within(row.distance, 0, 500_000) || !within(row.tick, 0, 36_000) || parseLane(row.lane) === null ||
      (row.status !== 'active' && row.status !== 'lost' && row.status !== 'finished')) return null
    const cars = commonCars ?? parseCars(row.cars)
    if (!cars) return null
    racers.push({ distance: row.distance, tick: row.tick, lane: row.lane as number, status: row.status,
      cars, lastChange: 0, nextSpawn: 0, seed: 0 })
  }
  return { racers, winner: frame.winner }
}
