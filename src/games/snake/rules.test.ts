import { expect, it } from 'vitest'
import { createSnake, replaySnake, stepSnake, ticksPerSecond } from './rules'
it('replays the same turns for the same seed and ignores a reversal', () => {
  const play = () => stepSnake(stepSnake(stepSnake(createSnake(17), 'left'), 'up'), 'right')
  expect(play()).toEqual(play())
  expect(stepSnake(createSnake(17), 'left').body[0]).toEqual({ x: 13, y: 12 })
})
it('grows, awards points, and chooses a free cell', () => {
  let state = createSnake(19)
  for (let x = 13; x <= 22; x++) {
    state = stepSnake({ ...state, food: { x, y: 12 } })
    expect(state.body).not.toContainEqual(state.food)
  }
  expect(state.score).toBe(100)
  expect(state.body).toHaveLength(13)
  expect(ticksPerSecond(state.score)).toBe(8)
})
it('allows the vacated tail and rejects other collisions', () => {
  const state = { ...createSnake(8), food: null, body: [{ x: 1, y: 1 }, { x: 0, y: 1 }, { x: 0, y: 2 }, { x: 1, y: 2 }] }
  expect(stepSnake(state, 'down').status).toBe('active')
  expect(stepSnake({ ...state, body: [...state.body, { x: 2, y: 2 }] }, 'down').status).toBe('lost')
  expect(stepSnake({ ...state, body: [{ x: 23, y: 1 }] }).status).toBe('lost')
})
it('wins when the final free cell is eaten', () => {
  const food = { x: 1, y: 0 }
  const body = Array.from({ length: 576 }, (_, index) => ({ x: index % 24, y: Math.floor(index / 24) })).filter(cell => cell.x !== food.x || cell.y !== food.y)
  expect(stepSnake({ ...createSnake(3), body, food })).toMatchObject({ status: 'won', food: null, score: 10 })
})
it('validates terminal ticks and rejects impossible input logs', () => {
  expect(replaySnake(17, [], 12)).toMatchObject({ score: expect.any(Number) })
  expect(replaySnake(17, [], 11)).toBeNull()
  expect(replaySnake(17, [{ tick: 1, direction: 'left' }], 12)).toBeNull()
  expect(replaySnake(17, [{ tick: 1, direction: 'up' }, { tick: 1, direction: 'right' }], 13)).toBeNull()
})
