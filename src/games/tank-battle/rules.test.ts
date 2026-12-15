import { expect, it } from 'vitest'
import { createBattle, stepBattle, type Input } from './rules'
const idle: Input = { x: 0, y: 0, angle: 0, fire: false }
it('blocks movement at a wall and limits the fire rate', () => {
  const game = createBattle()
  game.time = 0
  game.tanks[0].x = 300
  const next = stepBattle(game, [{ ...idle, x: 1, fire: true }, idle], 1 / 30)
  expect(next.tanks[0].x).toBe(300)
  expect(next.tanks[0].cooldown).toBe(.45)
  expect(stepBattle(next, [{ ...idle, fire: true }, idle], 1 / 30).tanks[0].cooldown).toBeLessThan(.45)
})
it('advances the round on a hit and ends a best-of-three match', () => {
  const game = createBattle()
  game.time = 0
  game.points = [1, 0]
  game.tanks[1].hp = 1
  game.bullets = [{ x: 816, y: 320, angle: 0, owner: 0, life: 1 }]
  const next = stepBattle(game, [idle, idle], 1 / 30)
  expect(next.points).toEqual([2, 0])
  expect(next.winner).toBe(0)
})
