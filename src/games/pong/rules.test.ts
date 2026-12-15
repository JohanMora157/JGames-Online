import { expect, it } from 'vitest'
import { botPaddle, createPong, stepPong } from './rules'
it('reflects a high speed shot at the paddle plane', () => {
  const state = { ...createPong(4), x: 55, y: 280, vx: -680, vy: 0, wait: 0 }
  expect(stepPong(state, [270, 270], 1 / 30).vx).toBeGreaterThan(0)
})
it('ends at seven and never counts the same goal twice', () => {
  const state = { ...createPong(4), x: 975, vx: 500, wait: 0, points: [6, 4] as [number, number] }
  const final = stepPong(state, [270, 270], 1 / 30)
  expect(final.points).toEqual([7, 4])
  expect(final.winner).toBe(0)
  expect(stepPong(final, [270, 270], 1 / 30)).toBe(final)
})

it('limits paddle acceleration while the bot pursues a stable aim point', () => {
  let y = 75
  let velocity = 0
  for (let frame = 0; frame < 35; frame++) {
    const step = botPaddle(y, 450, velocity, 1 / 60)
    expect(step.target).toBeGreaterThan(y)
    expect(Math.abs(step.speed - velocity)).toBeLessThanOrEqual(20.001)
    expect(step.speed).toBeLessThanOrEqual(236)
    y = step.target
    velocity = step.speed
  }
})

it('raises the speed by three percent and respects a configured cap', () => {
  const hit = { ...createPong(0), x: 54, y: 265, vx: -500, vy: 0, wait: 0 }
  const spedUp = stepPong(hit, [265, 265], 1 / 60)
  expect(Math.hypot(spedUp.vx, spedUp.vy)).toBeCloseTo(515)
  const capped = stepPong(hit, [265, 265], 1 / 60, 505)
  expect(Math.hypot(capped.vx, capped.vy)).toBeCloseTo(505)
})
