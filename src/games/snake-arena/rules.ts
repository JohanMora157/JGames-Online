export const radius = 1540
export const baseSpeed = 92
export const foodTarget = 420
export const tau = Math.PI * 2
const colors = [0xbda1ff, 0x75f4a9, 0xffb66c, 0x76adff, 0xff7992]
type Point = { x: number; y: number }
export type Worm = {
  id: number; bot: boolean; alias: string; color: number; alive: boolean; x: number; y: number
  angle: number; mass: number; path: Point[]; respawn: number; trail: number; boosting?: boolean; botAngle?: number
}
export type Arena = { worms: Worm[]; pellets: Point[]; seed: number; time: number }
function random(state: Arena) {
  state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0
  return state.seed / 0x100000000
}
function anywhere(state: Arena, limit = radius - 28) {
  const direction = random(state) * tau
  const distance = Math.sqrt(random(state)) * limit
  return { x: Math.cos(direction) * distance, y: Math.sin(direction) * distance }
}
function spawn(state: Arena, id: number): Worm {
  let point = anywhere(state, radius * .75)
  for (let index = 0; index < 20; index++) {
    if (!state.worms.some(other => other.alive && Math.hypot(other.x - point.x, other.y - point.y) < 125)) break
    point = anywhere(state, radius * .75)
  }
  return {
    ...point, id, bot: id !== 0, alias: id === 0 ? 'Tú' : 'BOT ' + id, color: colors[id % colors.length],
    alive: true, angle: Math.atan2(-point.y, -point.x), mass: 30, path: [point], respawn: 0, trail: 0,
  }
}
export function createArena(seed: number, humans = 1, bots = 4): Arena {
  const state: Arena = { worms: [], pellets: [], seed, time: 0 }
  for (let index = 0; index < humans + bots; index++) {
    const worm = spawn(state, index)
    if (index < humans && humans > 1) { worm.bot = false; worm.alias = 'Jugador ' + (index + 1) }
    if (index >= humans) worm.bot = true
    state.worms.push(worm)
  }
  for (let index = 0; index < foodTarget; index++) state.pellets.push(anywhere(state))
  return state
}

export function respawnPlayer(state: Arena, id = 0) {
  const player = state.worms[id]
  if (!player.alive && player.respawn <= state.time) state.worms[id] = { ...spawn(state, id), alias: player.alias, bot: player.bot, color: player.color }
}

function bot(worm: Worm, state: Arena) {
  if (Math.hypot(worm.x, worm.y) > radius - 165) return Math.atan2(-worm.y, -worm.x)
  if (worm.id % 3 !== 0) {
    const rival = state.worms.find(other => other.id !== worm.id && other.alive &&
      Math.hypot(other.x - worm.x, other.y - worm.y) < (worm.id % 3 === 1 ? 190 : 110))
    if (rival) {
      const approach = Math.atan2(rival.y - worm.y, rival.x - worm.x)
      return approach + (worm.id % 3 === 1 ? Math.PI : .45)
    }
  }
  let target = state.pellets[0]
  let closest = Infinity
  for (const pellet of state.pellets) {
    const distance = (pellet.x - worm.x) ** 2 + (pellet.y - worm.y) ** 2
    if (distance < closest) { target = pellet; closest = distance }
  }
  return target ? Math.atan2(target.y - worm.y, target.x - worm.x) : worm.angle
}

const key = (x: number, y: number) => Math.floor(x / 48) + ',' + Math.floor(y / 48)
export type ArenaInput = { angle: number | null; boost: boolean; respawn: boolean }
export function tickArena(state: Arena, inputs: readonly ArenaInput[], dt: number) {
  state.time += dt
  for (let i = 1; i < state.worms.length; i++) {
    const worm = state.worms[i]
    if (worm.bot && !worm.alive && worm.respawn <= state.time) state.worms[i] = spawn(state, worm.id)
  }
  const cells = new Map<string, { worm: Worm; point: Point }[]>()
  for (const worm of state.worms) {
    if (!worm.alive) continue
    const input = inputs[worm.id]
    if (worm.bot && (worm.botAngle === undefined || (Math.floor(state.time * 30) + worm.id) % 5 === 0)) {
      worm.botAngle = bot(worm, state)
    }
    const target = worm.bot ? worm.botAngle ?? worm.angle : input?.angle ?? worm.angle
    const turn = Math.atan2(Math.sin(target - worm.angle), Math.cos(target - worm.angle))
    worm.angle += Math.max(-3.3 * dt, Math.min(3.3 * dt, turn))
    const fast = !worm.bot && input?.boost && worm.mass > 15
    worm.boosting = !!fast
    const speed = fast ? 175 : baseSpeed
    worm.x += Math.cos(worm.angle) * speed * dt
    worm.y += Math.sin(worm.angle) * speed * dt
    if (fast) {
      worm.mass = Math.max(15, worm.mass - 2 * dt)
      worm.trail += dt
      if (worm.trail > .45 && state.pellets.length < 500) {
        worm.trail = 0
        state.pellets.push(worm.path.at(-1) ?? { x: worm.x, y: worm.y })
      }
    }
    if (Math.hypot(worm.x - worm.path[0].x, worm.y - worm.path[0].y) >= 10) {
      worm.path.unshift({ x: worm.x, y: worm.y })
    }
    worm.path.length = Math.min(worm.path.length, Math.ceil(worm.mass / 2) + 8)
    for (const point of [{ x: worm.x, y: worm.y }, ...worm.path]) {
      const name = key(point.x, point.y)
      const bucket = cells.get(name) ?? []
      bucket.push({ worm, point })
      cells.set(name, bucket)
    }
  }
  const dead = new Set<Worm>()
  for (const worm of state.worms) {
    if (!worm.alive) continue
    if (Math.hypot(worm.x, worm.y) >= radius - 9) dead.add(worm)
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) {
      for (const hit of cells.get(key(worm.x + x * 48, worm.y + y * 48)) ?? []) {
        if (hit.worm !== worm && Math.hypot(hit.point.x - worm.x, hit.point.y - worm.y) < 20) dead.add(worm)
      }
    }
    if (dead.has(worm)) continue
    for (let i = state.pellets.length - 1; i >= 0; i--) {
      const pellet = state.pellets[i]
      if (Math.hypot(pellet.x - worm.x, pellet.y - worm.y) < 16) {
        state.pellets.splice(i, 1)
        worm.mass = Math.min(300, worm.mass + 1)
      }
    }
  }
  for (const worm of dead) {
    worm.alive = false
    worm.respawn = state.time + 3
    for (let i = 0; i < worm.path.length && state.pellets.length < 500; i += 3) state.pellets.push(worm.path[i])
  }
  while (state.pellets.length < foodTarget) state.pellets.push(anywhere(state))
}
