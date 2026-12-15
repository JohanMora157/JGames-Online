import { expect, it } from 'vitest'
import { botInput, createBattle, maxAmmo, replayTank, stepBattle, tankScore, type Input } from './rules'
import { blocked, height, mapIds, spawnPoints, width } from './maps'

const idle: Input = { x: 0, y: 0, angle: 0, fire: false }
it('blocks movement at a wall and limits the fire rate', () => {
  const game = createBattle()
  game.time = 0
  game.tanks[0].x = 323
  const next = stepBattle(game, [{ ...idle, x: 1, fire: true }, idle], 1 / 30)
  expect(next.tanks[0].x).toBe(323)
  expect(next.tanks[0].cooldown).toBe(.45)
  expect(stepBattle(next, [{ ...idle, fire: true }, idle], 1 / 30).tanks[0].cooldown).toBeLessThan(.45)
})
it('advances the round on a hit and ends a best-of-three match', () => {
  const game = createBattle()
  game.time = 0
  game.points = [1, 0]
  game.tanks[1].hp = 1
  game.bullets = [{ x: spawnPoints[1].x - 30, y: spawnPoints[1].y, angle: 0, owner: 0, life: 1 }]
  const next = stepBattle(game, [idle, idle], 1 / 30)
  expect(next.points).toEqual([2, 0])
  expect(next.winner).toBe(0)
})
it('uses one round per shot, recharges on the two-second boundary, and stops at five', () => {
  let game = { ...createBattle(), time: 0 }
  game = stepBattle(game, [{ ...idle, fire: true }, idle], 1 / 60)
  expect(game.tanks[0].ammo).toBe(maxAmmo - 1)
  for (let tick = 0; tick < 119; tick++) game = stepBattle(game, [idle, idle], 1 / 60)
  expect(game.tanks[0].ammo).toBe(maxAmmo - 1)
  game = stepBattle(game, [idle, idle], 1 / 60)
  expect(game.tanks[0].ammo).toBe(maxAmmo)
  game.tanks[0].ammo = 0
  game = stepBattle(game, [{ ...idle, fire: true }, idle], 1 / 60)
  expect(game.bullets).toHaveLength(0)
  expect(game.tanks[0].cooldown).toBe(0)
  game = stepBattle(game, [idle, idle], 18)
  expect(game.tanks[0].ammo).toBe(maxAmmo)
})
it('keeps both spawns clear and connected on every map', () => {
  for (const map of mapIds) {
    const [left, right] = spawnPoints
    expect(blocked(map, left.x, left.y, 34)).toBe(false)
    expect(blocked(map, right.x, right.y, 34)).toBe(false)
    const queue: { x: number; y: number }[] = [left]
    const visited = new Set<string>()
    let accessible = false
    for (let index = 0; index < queue.length; index++) {
      const point = queue[index]
      if (Math.hypot(point.x - right.x, point.y - right.y) <= 20) { accessible = true; break }
      for (const [x, y] of [[point.x + 15, point.y], [point.x - 15, point.y], [point.x, point.y + 15], [point.x, point.y - 15]]) {
        const id = x + ':' + y
        if (x < 22 || x > width - 22 || y < 22 || y > height - 22 || visited.has(id) || blocked(map, x, y, 24)) continue
        visited.add(id)
        queue.push({ x, y })
      }
    }
    expect(accessible, map).toBe(true)
  }
})
it('advances the survival wave and tracks streaks', () => {
  const game = createBattle('forest', true)
  game.time = 0
  game.tanks[1].hp = 1
  game.bullets = [{ x: spawnPoints[1].x - 26, y: spawnPoints[1].y, angle: 0, owner: 0, life: 1 }]
  const next = stepBattle(game, [idle, idle], 1 / 60)
  expect(next).toMatchObject({ round: 2, defeated: 1, streak: 1, best: 1, winner: null })
})

it('uses the same fixed-step survival rules in the terminal replay', () => {
  const player = { ...idle, fire: true }
  let state = createBattle('base', true)
  while (state.winner === null) state = stepBattle(state, [player, botInput(state)], 1 / 60)
  const input = { tick: 1, x: 0, y: 0, milli: 0, fire: true }
  expect(replayTank([input], state.ticks)).toMatchObject({ score: tankScore(state), bestStreak: state.best })
  expect(replayTank([{ ...input, milli: 3200 }], state.ticks)).toBeNull()
})
