export const spaceWidth = 720
export const spaceHeight = 540
export const spaceHz = 30
const maxTicks = 30_000
const powerNames = ['double', 'triple', 'shield', 'repair', 'missile', 'rapid'] as const
type Power = (typeof powerNames)[number]
export type SpaceInput = { x: number; y: number; fire: boolean; missile: boolean }
export type SpaceTurn = SpaceInput & { tick: number }
export const neutralSpace: SpaceInput = { x: 0, y: 0, fire: false, missile: false }
type Ship = { x: number; y: number; hp: number; shot: number; shield: number; tier: number; rapid: number; missiles: number; safe: number }
type Enemy = { x: number; y: number; hp: number; kind: number; direction: number; phase: number }
type Shot = { x: number; y: number; vx: number; vy: number; enemy: boolean; damage: number }
type Pickup = { x: number; y: number; kind: Power }
export type SpaceRun = {
  seed: number; tick: number; wave: number; breakUntil: number; score: number; streak: number; best: number
  kills: number; ships: Ship[]; enemies: Enemy[]; shots: Shot[]; pickups: Pickup[]; done: boolean
}
const limit = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
function random(state: SpaceRun, max: number) {
  state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0
  return state.seed % max
}
function newWave(state: SpaceRun) {
  state.wave++
  const wave = state.wave
  if (wave % 4 === 0) {
    state.enemies = [{ x: 360, y: 68, hp: 18 + wave * 2, kind: 3, direction: 1, phase: 0 }]
    return
  }
  const count = Math.min(12, 4 + wave)
  state.enemies = Array.from({ length: count }, (_, index) => ({
    x: 55 + (index % 6) * 117, y: -30 - Math.floor(index / 6) * 58 - (index % 3) * 25,
    hp: 1 + Number(wave > 2 && index % 3 === 0), kind: (index + wave) % 3, direction: index % 2 === 0 ? 1 : -1,
    phase: random(state, 100),
  }))
}
export function createSpace(seed: number, players = 1): SpaceRun {
  return {
    seed, tick: 0, wave: 0, breakUntil: 45, score: 0, streak: 0, best: 0, kills: 0, done: false,
    ships: Array.from({ length: players }, (_, i) => ({
      x: players === 1 ? 360 : 280 + 160 * i, y: 454, hp: 3, shot: 0, shield: 0, tier: 1, rapid: 0, missiles: 0, safe: 0,
    })),
    enemies: [], shots: [], pickups: [],
  }
}
export function parseSpaceInput(value: unknown): SpaceInput | null {
  if (!value || typeof value !== 'object') return null
  const input = value as Partial<SpaceInput>
  if (!Number.isInteger(input.x) || !Number.isInteger(input.y) || Math.abs(input.x ?? 2) > 1 || Math.abs(input.y ?? 2) > 1 ||
    typeof input.fire !== 'boolean' || typeof input.missile !== 'boolean') return null
  return { x: input.x!, y: input.y!, fire: input.fire, missile: input.missile }
}
function hurt(state: SpaceRun, ship: Ship) {
  if (ship.safe > 0 || ship.shield > 0) return
  ship.hp--
  ship.safe = 38
  state.streak = 0
}
function collect(ship: Ship, power: Pickup) {
  switch (power.kind) {
    case 'double': ship.tier = Math.max(2, ship.tier); break
    case 'triple': ship.tier = 3; break
    case 'shield': ship.shield = 180; break
    case 'repair': ship.hp = Math.min(3, ship.hp + 1); break
    case 'missile': ship.missiles = Math.min(4, ship.missiles + 2); break
    case 'rapid': ship.rapid = 210; break
  }
}
export function tickSpace(state: SpaceRun, inputs: readonly SpaceInput[]) {
  if (state.done) return
  const tick = ++state.tick
  if (state.enemies.length === 0 && tick >= state.breakUntil) newWave(state)
  for (const [index, ship] of state.ships.entries()) {
    if (!ship.hp) continue
    const input = inputs[index] ?? neutralSpace
    const speed = input.x && input.y ? 5 : 7
    ship.x = limit(ship.x + input.x * speed, 22, spaceWidth - 22)
    ship.y = limit(ship.y + input.y * speed, 50, spaceHeight - 24)
    ship.safe = Math.max(0, ship.safe - 1)
    ship.shield = Math.max(0, ship.shield - 1)
    ship.rapid = Math.max(0, ship.rapid - 1)
    ship.shot = Math.max(0, ship.shot - 1)
    if (ship.shot === 0 && state.shots.length < 57) {
      if (input.missile && ship.missiles) {
        ship.missiles--
        ship.shot = 16
        state.shots.push({ x: ship.x, y: ship.y - 17, vx: 0, vy: -10, enemy: false, damage: 5 })
      } else if (input.fire) {
        ship.shot = ship.rapid > 0 ? 4 : 8
        for (let projectile = 0; projectile < ship.tier; projectile++) {
          state.shots.push({ x: ship.x + 7 * (2 * projectile - ship.tier + 1), y: ship.y - 15,
            vx: 2 * projectile - ship.tier + 1, vy: -12, enemy: false, damage: 1 })
        }
      }
    }
  }
  for (const enemy of state.enemies) {
    if (enemy.kind === 3 || enemy.kind === 1) {
      enemy.x += enemy.direction * (enemy.kind === 3 ? 4 : 2)
      if (enemy.x < 45 || enemy.x > 675) { enemy.x = limit(enemy.x, 45, 675); enemy.direction *= -1 }
    }
    if (enemy.kind !== 3) {
      enemy.y += Math.min(4, 1 + Math.floor(state.wave / 4))
      for (const ship of state.ships) {
        if (ship.hp && Math.abs(ship.x - enemy.x) < 27 && Math.abs(ship.y - enemy.y) < 23) { hurt(state, ship); enemy.y = 570 }
      }
      if (enemy.y > 560) enemy.y = -30
    }
    const interval = enemy.kind === 3 ? 28 : Math.max(38, 82 - state.wave * 2)
    if (enemy.y > 0 && (tick + enemy.phase) % interval === 0 && state.shots.length < 57) {
      const target = state.ships.find(ship => ship.hp)
      const vx = enemy.kind === 2 && target ? limit(Math.round((target.x - enemy.x) / 70), -4, 4) : 0
      const spread = enemy.kind === 3 ? [-4, 0, 4] : [vx]
      for (const offset of spread) state.shots.push({ x: enemy.x, y: enemy.y, vx: offset, vy: 6, enemy: true, damage: 1 })
    }
  }
  let shotIndex = 0
  for (const shot of state.shots) {
    shot.x += shot.vx
    shot.y += shot.vy
    if (shot.x < -20 || shot.x > 740 || shot.y < -30 || shot.y > 560) continue
    if (shot.enemy) {
      const ship = state.ships.find(ship => ship.hp > 0 && Math.abs(ship.x - shot.x) < 16 && Math.abs(ship.y - shot.y) < 17)
      if (ship) { hurt(state, ship); continue }
    } else {
      const enemy = state.enemies.find(enemy => enemy.hp > 0 && Math.abs(enemy.x - shot.x) < (enemy.kind === 3 ? 52 : 20) &&
        Math.abs(enemy.y - shot.y) < (enemy.kind === 3 ? 28 : 17))
      if (enemy) {
        enemy.hp -= shot.damage
        if (enemy.hp <= 0) {
          state.kills++
          state.streak++
          state.best = Math.max(state.best, state.streak)
          state.score += (enemy.kind === 3 ? 500 : 80) + Math.min(160, state.streak * 10)
          if ((enemy.kind === 3 || state.kills % 5 === 0) && state.pickups.length < 4) {
            state.pickups.push({ x: enemy.x, y: enemy.y, kind: powerNames[random(state, powerNames.length)] })
          }
        }
        continue
      }
    }
    state.shots[shotIndex++] = shot
  }
  state.shots.length = shotIndex
  if (state.enemies.some(enemy => enemy.hp <= 0)) {
    state.enemies = state.enemies.filter(enemy => enemy.hp > 0)
    if (state.enemies.length === 0) state.breakUntil = tick + 60
  }
  let pickupIndex = 0
  for (const pickup of state.pickups) {
    pickup.y += 2
    if (pickup.y > spaceHeight + 20) continue
    const ship = state.ships.find(ship => ship.hp > 0 && Math.abs(ship.x - pickup.x) < 24 && Math.abs(ship.y - pickup.y) < 25)
    if (ship) collect(ship, pickup)
    else state.pickups[pickupIndex++] = pickup
  }
  state.pickups.length = pickupIndex
  state.done = tick >= maxTicks || state.ships.every(ship => ship.hp === 0)
}
export function replaySpace(seed: number, inputs: readonly SpaceTurn[], terminalTick: number) {
  if (!Number.isInteger(terminalTick) || terminalTick < 1 || terminalTick > maxTicks || inputs.length > 4096) return null
  const state = createSpace(seed)
  let cursor = 0
  let input = neutralSpace
  for (let tick = 1; tick <= terminalTick; tick++) {
    const change = inputs[cursor]
    if (change && (!Number.isInteger(change.tick) || change.tick < tick)) return null
    if (change?.tick === tick) {
      const parsed = parseSpaceInput(change)
      if (!parsed) return null
      input = parsed
      cursor++
    }
    tickSpace(state, [input])
    if (state.done) return tick === terminalTick && cursor === inputs.length
      ? { score: state.score, minimumDurationMs: tick * 1000 / spaceHz } : null
  }
  return null
}
