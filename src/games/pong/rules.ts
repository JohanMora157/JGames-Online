export const width = 960
export const height = 540
export const maxBallSpeed = 680
const paddleHalf = 51
const center = height / 2
export type Pong = {
  paddles: [number, number]; points: [number, number]; x: number; y: number
  vx: number; vy: number; wait: number; winner: 0 | 1 | null; seed: number
}
export function createPong(seed: number): Pong {
  return { paddles: [center, center], points: [0, 0], x: width / 2, y: center, vx: 300, vy: 105, wait: 3, winner: null, seed }
}
const clamp = (y: number, min: number, max: number) => Math.min(max, Math.max(min, y))
export function stepPong(state: Pong, targets: [number, number], dt: number, speedCap = maxBallSpeed): Pong {
  if (state.winner !== null) return state
  const next: Pong = { ...state, points: [...state.points], paddles: [
    clamp(state.paddles[0] + clamp(targets[0] - state.paddles[0], -420 * dt, 420 * dt), paddleHalf, height - paddleHalf),
    clamp(state.paddles[1] + clamp(targets[1] - state.paddles[1], -420 * dt, 420 * dt), paddleHalf, height - paddleHalf),
  ] }
  if (next.wait > 0) { next.wait = Math.max(0, next.wait - dt); return next }
  next.x += next.vx * dt
  next.y += next.vy * dt
  if (next.y < 9 || next.y > height - 9) {
    next.y = clamp(next.y, 9, height - 9)
    next.vy *= -1
  }
  const index = next.vx < 0 ? 0 : 1
  const plane = index === 0 ? 50 : width - 50
  if ((index === 0 ? state.x >= plane && next.x <= plane : state.x <= plane && next.x >= plane)) {
    const hitY = state.y + (next.y - state.y) * ((plane - state.x) / (next.x - state.x))
    if (Math.abs(hitY - next.paddles[index]) <= paddleHalf + 9) {
      const angle = clamp((hitY - next.paddles[index]) / paddleHalf, -1, 1) * 1.08
      const speed = Math.min(speedCap, Math.hypot(next.vx, next.vy) * 1.03)
      next.x = plane
      next.vx = Math.cos(angle) * speed * (index === 0 ? 1 : -1)
      next.vy = Math.sin(angle) * speed
    }
  }
  if (next.x < -9 || next.x > width + 9) {
    const scorer = next.x < 0 ? 1 : 0
    next.points[scorer]++
    if (next.points[scorer] >= 7) return { ...next, winner: scorer }
    next.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0
    return { ...next, x: width / 2, y: center, vx: scorer === 0 ? -300 : 300, vy: (next.seed % 241) - 120, wait: 1 }
  }
  return next
}

export function botPaddle(current: number, target: number, velocity: number, dt: number) {
  const desired = clamp((target - current) * 10, -236, 236)
  const speed = velocity + clamp(desired - velocity, -1200 * dt, 1200 * dt)
  return { speed, target: clamp(current + speed * dt, paddleHalf, height - paddleHalf) }
}
