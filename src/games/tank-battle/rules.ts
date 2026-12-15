export const width = 960
export const height = 640
export const walls = [
  { x: 322, y: 120, w: 65, h: 260 }, { x: 573, y: 260, w: 65, h: 260 },
  { x: 415, y: 275, w: 130, h: 90 }, { x: 150, y: 490, w: 175, h: 42 },
  { x: 635, y: 108, w: 175, h: 42 },
]
export type Input = { x: number; y: number; angle: number; fire: boolean }
type Tank = { x: number; y: number; hp: number; angle: number; cooldown: number }
type Bullet = { x: number; y: number; angle: number; owner: number; life: number }
export type Battle = { tanks: [Tank, Tank]; bullets: Bullet[]; points: [number, number]; round: number; time: number; winner: number | null }
export function createBattle(): Battle {
  return { tanks: [
    { x: 116, y: 320, hp: 3, angle: 0, cooldown: 0 },
    { x: 844, y: 320, hp: 3, angle: Math.PI, cooldown: 0 },
  ], bullets: [], points: [0, 0], round: 1, time: -3, winner: null }
}
function blocked(x: number, y: number, margin: number) {
  return x < margin || y < margin || x > width - margin || y > height - margin ||
    walls.some(wall => x > wall.x - margin && x < wall.x + wall.w + margin && y > wall.y - margin && y < wall.y + wall.h + margin)
}
export function botInput(state: Battle): Input {
  const [player, bot] = state.tanks
  const angle = Math.atan2(player.y - bot.y, player.x - bot.x)
  const direction = Math.floor(Math.max(0, state.time) / 2.3) % 2 === 0 ? 1 : -1
  const direct = Math.hypot(player.x - bot.x, player.y - bot.y) > 170
  const x = direct ? Math.cos(angle) : Math.cos(angle + Math.PI / 2) * direction
  const y = direct ? Math.sin(angle) : Math.sin(angle + Math.PI / 2) * direction
  return blocked(bot.x + x * 48, bot.y + y * 48, 23)
    ? { x: Math.cos(angle + 1.4 * direction), y: Math.sin(angle + 1.4 * direction), angle, fire: true }
    : { x, y, angle, fire: true }
}
export function stepBattle(state: Battle, inputs: [Input, Input], dt: number): Battle {
  if (state.winner !== null) return state
  const next: Battle = { ...state, time: state.time + dt, tanks: [{ ...state.tanks[0] }, { ...state.tanks[1] }], bullets: [], points: [...state.points] }
  if (state.time < 0) return next
  const bullets = [...state.bullets]
  next.tanks.forEach((tank, index) => {
    const input = inputs[index]
    const other = next.tanks[1 - index]
    const scale = Math.max(1, Math.hypot(input.x, input.y))
    const x = tank.x + input.x / scale * 180 * dt
    const y = tank.y + input.y / scale * 180 * dt
    const canMove = (x: number, y: number) => !blocked(x, y, 22) && Math.hypot(x - other.x, y - other.y) >= 44
    if (canMove(x, tank.y)) tank.x = x
    if (canMove(tank.x, y)) tank.y = y
    tank.angle = input.angle
    tank.cooldown = Math.max(0, tank.cooldown - dt)
    if (input.fire && tank.cooldown === 0) {
      tank.cooldown = .45
      const muzzleX = tank.x + Math.cos(tank.angle) * 27
      const muzzleY = tank.y + Math.sin(tank.angle) * 27
      if (!blocked(muzzleX, muzzleY, 3)) bullets.push({ x: muzzleX, y: muzzleY, angle: tank.angle, owner: index, life: 1.5 })
    }
  })
  for (const bullet of bullets) {
    const x = bullet.x + Math.cos(bullet.angle) * 360 * dt
    const y = bullet.y + Math.sin(bullet.angle) * 360 * dt
    const target = next.tanks[1 - bullet.owner]
    if (blocked(x, y, 3) || bullet.life <= dt) continue
    if (Math.hypot(x - target.x, y - target.y) <= 24) target.hp = Math.max(0, target.hp - 1)
    else next.bullets.push({ ...bullet, x, y, life: bullet.life - dt })
  }
  const [left, right] = next.tanks
  if (!left.hp || !right.hp || next.time >= 90) {
    if (left.hp !== right.hp) next.points[left.hp > right.hp ? 0 : 1]++
    if (next.points[0] >= 2 || next.points[1] >= 2 || next.round >= 5) {
      return { ...next, winner: next.points[0] === next.points[1] ? -1 : next.points[0] > next.points[1] ? 0 : 1 }
    }
    return { ...createBattle(), points: next.points, round: next.round + 1 }
  }
  return next
}
