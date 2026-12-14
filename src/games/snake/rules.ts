export const size = 24
export type Direction = 'up' | 'down' | 'left' | 'right'
export type Cell = { x: number; y: number }
export const vectors: Record<Direction, Cell> = {
  up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 },
}
export type Snake = {
  body: Cell[]; food: Cell | null; direction: Direction; seed: number
  score: number; tick: number; status: 'active' | 'lost' | 'won'
}
const same = (a: Cell, b: Cell) => a.x === b.x && a.y === b.y
function chooseFood(body: Cell[], seed: number) {
  const occupied = new Set(body.map(cell => cell.y * size + cell.x))
  const free = Array.from({ length: size * size }, (_, index) => index).filter(index => !occupied.has(index))
  const nextSeed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  const pick = free[nextSeed % free.length]
  return { seed: nextSeed, food: pick === undefined ? null : { x: pick % size, y: Math.floor(pick / size) } }
}
export function createSnake(seed: number): Snake {
  const body = [{ x: 12, y: 12 }, { x: 11, y: 12 }, { x: 10, y: 12 }]
  return { body, ...chooseFood(body, seed), direction: 'right', tick: 0, score: 0, status: 'active' }
}
export function canTurn(from: Direction, to: Direction) {
  return vectors[from].x * vectors[to].x + vectors[from].y * vectors[to].y === 0
}
export function stepSnake(state: Snake, turn?: Direction): Snake {
  if (state.status !== 'active') return state
  const direction = turn && canTurn(state.direction, turn) ? turn : state.direction
  const vector = vectors[direction]
  const head = { x: state.body[0].x + vector.x, y: state.body[0].y + vector.y }
  const grows = state.food !== null && same(head, state.food)
  const remaining = grows ? state.body : state.body.slice(0, -1)
  const next = { ...state, tick: state.tick + 1, direction }
  if (head.x < 0 || head.x >= size || head.y < 0 || head.y >= size || remaining.some(cell => same(cell, head))) {
    return { ...next, status: 'lost' }
  }
  const body = [head, ...remaining]
  if (!grows) return { ...next, body }
  const food = chooseFood(body, state.seed)
  return { ...next, ...food, body, score: state.score + 10, status: food.food ? 'active' : 'won' }
}
export function ticksPerSecond(score: number) {
  return Math.min(15, 6 + Math.floor(score / 50))
}

export type SnakeTurn = { tick: number; direction: Direction }

export function replaySnake(seed: number, inputs: readonly SnakeTurn[], terminalTick: number) {
  if (!Number.isInteger(terminalTick) || terminalTick < 1 || terminalTick > 18_000 || inputs.length > terminalTick) return null
  let state = createSnake(seed)
  let inputIndex = 0
  let minimumDurationMs = 0
  for (let tick = 1; tick <= terminalTick; tick++) {
    const input = inputs[inputIndex]
    if (input && input.tick < tick) return null
    let turn: Direction | undefined
    if (input?.tick === tick) {
      if (!Object.hasOwn(vectors, input.direction) || !canTurn(state.direction, input.direction)) return null
      turn = input.direction
      inputIndex++
    }
    minimumDurationMs += 1000 / ticksPerSecond(state.score)
    state = stepSnake(state, turn)
    if (state.status !== 'active') {
      return tick === terminalTick && inputIndex === inputs.length ? { score: state.score, minimumDurationMs } : null
    }
  }
  return null
}
