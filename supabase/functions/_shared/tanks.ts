import { blocked, spawnPoints, type MapId } from './tankMaps.ts'
export { width, height } from './tankMaps.ts'
export const maxAmmo = 5
export const reloadSeconds = 2
export const fireCooldown = .45

export type Input = { x: number; y: number; angle: number; fire: boolean }
type Tank = { x: number; y: number; hp: number; angle: number; cooldown: number; ammo: number; reload: number; shield: number; haste: number; rocket: boolean }
type Bullet = { x: number; y: number; angle: number; owner: number; life: number; rocket?: boolean }
const powerKinds = ['rocket', 'shield', 'repair', 'haste', 'ammo'] as const
type Power = { x: number; y: number; kind: (typeof powerKinds)[number]; slot: number }
export type Battle = {
  tanks: [Tank, Tank]; bullets: Bullet[]; points: [number, number]; round: number; time: number; winner: number | null
  map: MapId; survival: boolean; ticks: number; streak: number; best: number; defeated: number
  power: Power | null; nextPower: number
}
function tankAt(index: 0 | 1): Tank {
  return { ...spawnPoints[index], hp: 3, angle: index * Math.PI, cooldown: 0, ammo: maxAmmo, reload: 0, shield: 0, haste: 0, rocket: false }
}
export function createBattle(map: MapId = 'base', survival = false): Battle {
  return { tanks: [tankAt(0), tankAt(1)], bullets: [], points: [0, 0], round: 1, time: -3, winner: null,
    map, survival, ticks: 0, streak: 0, best: 0, defeated: 0, power: null, nextPower: 9 }
}

export function botInput(state: Battle): Input {
  const [player, bot] = state.tanks
  const angle = Math.atan2(player.y - bot.y, player.x - bot.x)
  const direction = Math.floor(Math.max(0, state.time) / 2.3) % 2 === 0 ? 1 : -1
  const heading = Math.hypot(player.x - bot.x, player.y - bot.y) > 170 ? angle : angle + Math.PI / 2 * direction
  const turn = blocked(state.map, bot.x + Math.cos(heading) * 48, bot.y + Math.sin(heading) * 48, 23)
  const course = turn ? angle + 1.4 * direction : heading
  // Reserve shots when cover obstructs the target.
  const distance = Math.hypot(player.x - bot.x, player.y - bot.y)
  let fire = distance < 520
  for (let ray = 30; ray < distance && fire; ray += 23) {
    fire = !blocked(state.map, bot.x + Math.cos(angle) * ray, bot.y + Math.sin(angle) * ray, 3)
  }
  return { x: Math.cos(course), y: Math.sin(course), angle, fire }
}

function restock(tank: Tank, dt: number) {
  if (tank.ammo === maxAmmo) return
  tank.reload += dt
  while (tank.reload + 1e-9 >= reloadSeconds && tank.ammo < maxAmmo) {
    tank.reload = Math.max(0, tank.reload - reloadSeconds)
    tank.ammo++
  }
  if (tank.ammo === maxAmmo) tank.reload = 0
}

function applyPower(tank: Tank, power: Power) {
  if (power.kind === 'shield') tank.shield = 4
  if (power.kind === 'haste') tank.haste = 4
  if (power.kind === 'repair') tank.hp = Math.min(3, tank.hp + 1)
  if (power.kind === 'rocket') tank.rocket = true
  if (power.kind === 'ammo') { tank.ammo = maxAmmo; tank.reload = 0 }
}

export function stepBattle(state: Battle, inputs: [Input, Input], dt: number): Battle {
  if (state.winner !== null) return state
  const next: Battle = { ...state, ticks: state.ticks + 1, time: state.time + dt, tanks: [{ ...state.tanks[0] }, { ...state.tanks[1] }], bullets: [], points: [...state.points] }
  if (state.time < 0) return next
  if (!next.power && next.time >= next.nextPower) {
    const slot = Math.floor(next.nextPower / 9)
    next.power = { x: 540, y: slot % 2 === 0 ? 245 : 475, kind: powerKinds[(slot + state.round - 2) % powerKinds.length], slot }
    next.nextPower += 9
  }
  const bullets = [...state.bullets]
  next.tanks.forEach((tank, index) => {
    const input = inputs[index]
    const other = next.tanks[1 - index]
    const scale = Math.max(1, Math.hypot(input.x, input.y))
    const waveSpeed = state.survival && index === 1 ? Math.min(265, 170 + 11 * state.round) : 180
    const speed = waveSpeed * (tank.haste > 0 ? 1.22 : 1)
    const x = tank.x + input.x / scale * speed * dt
    const y = tank.y + input.y / scale * speed * dt
    const canMove = (x: number, y: number) => !blocked(state.map, x, y, 22) && Math.hypot(x - other.x, y - other.y) >= 44
    if (canMove(x, tank.y)) tank.x = x
    if (canMove(tank.x, y)) tank.y = y
    tank.angle = input.angle
    tank.cooldown = Math.max(0, tank.cooldown - dt)
    tank.shield = Math.max(0, tank.shield - dt)
    tank.haste = Math.max(0, tank.haste - dt)
    restock(tank, dt)
    if (next.power && Math.hypot(tank.x - next.power.x, tank.y - next.power.y) < 30) {
      applyPower(tank, next.power)
      next.power = null
      next.nextPower = Math.max(next.nextPower, next.time + 9)
    }
    if (input.fire && tank.cooldown === 0 && tank.ammo > 0) {
      tank.cooldown = fireCooldown
      tank.ammo--
      const muzzleX = tank.x + Math.cos(tank.angle) * 27
      const muzzleY = tank.y + Math.sin(tank.angle) * 27
      if (!blocked(state.map, muzzleX, muzzleY, 3)) {
        bullets.push({ x: muzzleX, y: muzzleY, angle: tank.angle, owner: index, life: 1.5, rocket: tank.rocket })
        tank.rocket = false
      }
    }
  })
  for (const bullet of bullets) {
    const x = bullet.x + Math.cos(bullet.angle) * 360 * dt
    const y = bullet.y + Math.sin(bullet.angle) * 360 * dt
    const target = next.tanks[1 - bullet.owner]
    if (blocked(state.map, x, y, 3) || bullet.life <= dt) continue
    if (Math.hypot(x - target.x, y - target.y) <= 24) {
      if (target.shield <= 0) {
        target.hp = Math.max(0, target.hp - (bullet.rocket ? 2 : 1))
        if (state.survival && bullet.owner === 1) next.streak = 0
      }
    } else next.bullets.push({ ...bullet, x, y, life: bullet.life - dt })
  }
  const [left, right] = next.tanks
  if (state.survival) {
    if (!left.hp || next.ticks >= 36_000) return { ...next, winner: 1 }
    if (!right.hp) {
      const streak = next.streak + 1
      return { ...createBattle(state.map, true), round: state.round + 1, defeated: state.defeated + 1,
        streak, ticks: next.ticks, best: Math.max(streak, state.best), tanks: [{ ...tankAt(0), hp: left.hp }, tankAt(1)] }
    }
    return next
  }
  if (!left.hp || !right.hp || next.time >= 90) {
    if (left.hp !== right.hp) next.points[left.hp > right.hp ? 0 : 1]++
    if (next.points[0] >= 2 || next.points[1] >= 2 || next.round >= 5) {
      return { ...next, winner: next.points[0] === next.points[1] ? -1 : next.points[0] > next.points[1] ? 0 : 1 }
    }
    return { ...createBattle(state.map), points: next.points, round: next.round + 1 }
  }
  return next
}

export type TankTurn = { tick: number; x: number; y: number; milli: number; fire: boolean }
export function parseTankTurn(value: unknown): TankTurn | null {
  if (!value || typeof value !== 'object') return null
  const input = value as Partial<TankTurn>
  if (!Number.isSafeInteger(input.tick) || !Number.isInteger(input.x) || !Number.isInteger(input.y) ||
    Math.abs(input.x ?? 2) > 1 || Math.abs(input.y ?? 2) > 1 || !Number.isInteger(input.milli) ||
    Math.abs(input.milli ?? 3142) > 3141 || typeof input.fire !== 'boolean') return null
  return { tick: input.tick!, x: input.x!, y: input.y!, milli: input.milli!, fire: input.fire }
}

export function tankScore(state: Battle) { return state.defeated * 100 + state.best * 25 }

export function replayTank(inputs: readonly TankTurn[], terminalTick: number) {
  if (!Number.isInteger(terminalTick) || terminalTick < 1 || terminalTick > 36_000 || inputs.length > 4096) return null
  let state = createBattle('base', true)
  let cursor = 0
  let input: Input = { x: 0, y: 0, angle: 0, fire: false }
  for (let tick = 1; tick <= terminalTick; tick++) {
    const change = inputs[cursor]
    if (change && change.tick < tick) return null
    if (change?.tick === tick) {
      const parsed = parseTankTurn(change)
      if (!parsed) return null
      input = { x: parsed.x, y: parsed.y, angle: parsed.milli / 1000, fire: parsed.fire }
      cursor++
    }
    state = stepBattle(state, [input, botInput(state)], 1 / 60)
    if (state.winner !== null) return tick === terminalTick && cursor === inputs.length
      ? { score: tankScore(state), minimumDurationMs: tick * 1000 / 60, bestStreak: state.best } : null
  }
  return null
}
