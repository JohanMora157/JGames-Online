import { describe, expect, it } from 'vitest'
import { createSpace, neutralSpace, replaySpace, tickSpace } from '../../../supabase/functions/_shared/space'

describe('Space War', () => {
  it('spawns waves with a periodic boss and rewards kills and streaks', () => {
    const game = createSpace(91)
    for (let frame = 0; frame < 45; frame++) tickSpace(game, [neutralSpace])
    expect(game.wave).toBe(1)
    game.enemies = []
    game.breakUntil = game.tick
    game.wave = 3
    tickSpace(game, [neutralSpace])
    expect(game.enemies[0].kind).toBe(3)
    game.enemies[0].hp = 1
    game.shots = [{ x: game.enemies[0].x, y: game.enemies[0].y + 10, vx: 0, vy: -10, enemy: false, damage: 1 }]
    tickSpace(game, [neutralSpace])
    expect(game.enemies).toHaveLength(0)
    expect(game.score).toBeGreaterThanOrEqual(500)
    expect(game.best).toBe(1)
    expect(game.pickups).toHaveLength(1)
  })
  it('collects power-ups and continues after a partner loses their last life', () => {
    const game = createSpace(15, 2)
    const [pilot, wing] = game.ships
    game.pickups = [{ x: pilot.x, y: pilot.y - 2, kind: 'triple' }]
    wing.hp = 1
    game.shots = [{ x: wing.x, y: wing.y - 6, vx: 0, vy: 6, enemy: true, damage: 1 }]
    tickSpace(game, [neutralSpace, neutralSpace])
    expect(pilot.tier).toBe(3)
    expect(wing.hp).toBe(0)
    expect(game.done).toBe(false)
    game.shots = [{ x: pilot.x, y: pilot.y - 6, vx: 0, vy: 6, enemy: true, damage: 1 }]
    pilot.hp = 1
    tickSpace(game, [neutralSpace])
    expect(game.done).toBe(true)
  })
  it('replays the exact terminal score and rejects invalid changes', () => {
    const run = createSpace(6)
    const fire = { ...neutralSpace, fire: true }
    while (!run.done) tickSpace(run, [fire])
    expect(run.score).toBeGreaterThan(0)
    expect(replaySpace(6, [{ tick: 1, ...fire }], run.tick)?.score).toBe(run.score)
    expect(replaySpace(6, [{ tick: 1, ...fire, x: 2 }], run.tick)).toBeNull()
    expect(replaySpace(6, [{ tick: 1, ...fire }], run.tick - 1)).toBeNull()
  })
})
