import { record, within } from '../core/useMatchSync'
import { radius, type Arena, type ArenaInput } from './rules'

export function parseArenaInput(value: unknown): ArenaInput | null {
  const input = record(value)
  if (!input || (input.angle !== null && !within(input.angle, -Math.PI, Math.PI)) ||
    typeof input.boost !== 'boolean' || typeof input.respawn !== 'boolean') return null
  return { angle: input.angle, boost: input.boost, respawn: input.respawn }
}

function quantize(value: number) { return Math.round(value / 4) }
const worldLimit = Math.ceil(radius / 4) + 5
export function packArena(arena: Arena) {
  const alive = arena.worms.filter(worm => worm.alive)
  const pellets = arena.pellets.map(point => {
    let nearest = Infinity
    for (const worm of alive) nearest = Math.min(nearest, (point.x - worm.x) ** 2 + (point.y - worm.y) ** 2)
    return { point, nearest }
  }).sort((a, b) => a.nearest - b.nearest)
  return {
    t: Math.round(arena.time * 10),
    b: arena.worms.reduce((mask, worm, index) => worm.boosting ? mask | (1 << index) : mask, 0),
    w: arena.worms.map(worm => [
      quantize(worm.x), quantize(worm.y), Math.round(worm.angle * 100), Math.round(worm.mass * 10), worm.alive ? 1 : 0,
      Math.max(0, Math.round((worm.respawn - arena.time) * 10)), worm.color,
      ...worm.path.filter((_, index) => index % 5 === 0).slice(0, 32).flatMap(point => [quantize(point.x), quantize(point.y)]),
    ]),
    p: pellets.slice(0, 300).flatMap(({ point }) => [quantize(point.x), quantize(point.y)]),
  }
}
export type ArenaPacket = ReturnType<typeof packArena>
export function parseArena(value: unknown): ArenaPacket | null {
  const packet = record(value)
  if (!packet || !within(packet.t, 0, 4801) || (packet.b !== undefined && (!within(packet.b, 0, 63) || !Number.isInteger(packet.b))) || !Array.isArray(packet.w) || packet.w.length < 2 || packet.w.length > 6 ||
    !Array.isArray(packet.p) || packet.p.length > 600 || packet.p.length % 2 !== 0 ||
    !packet.p.every(n => within(n, -radius / 4 - 5, radius / 4 + 5))) return null
  const valid = packet.w.every(row => Array.isArray(row) && row.length >= 7 && row.length <= 71 &&
    row.length % 2 === 1 && row.every(n => typeof n === 'number' && Number.isFinite(n)) &&
    within(row[0], -worldLimit, worldLimit) && within(row[1], -worldLimit, worldLimit) && within(row[3], 0, 3000) &&
    row.slice(7).every(n => within(n, -worldLimit, worldLimit)))
  return valid ? value as ArenaPacket : null
}

export function unpackArena(frame: ArenaPacket): Arena {
  const time = frame.t / 10
  const pellets = []
  for (let i = 0; i < frame.p.length; i += 2) pellets.push({ x: frame.p[i] * 4, y: frame.p[i + 1] * 4 })
  return {
    time, seed: 0, pellets,
    worms: frame.w.map((row, id) => {
      const path = []
      for (let i = 7; i < row.length; i += 2) path.push({ x: row[i] * 4, y: row[i + 1] * 4 })
      return { id, alias: 'Jugador ' + (id + 1), bot: false, x: row[0] * 4, y: row[1] * 4, angle: row[2] / 100,
        mass: row[3] / 10, alive: row[4] === 1, boosting: !!(frame.b & (1 << id)), respawn: time + row[5] / 10, color: row[6], trail: 0, path }
    }),
  }
}
