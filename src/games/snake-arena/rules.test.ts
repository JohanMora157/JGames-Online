import { expect, it } from 'vitest'
import { createArena, radius, respawnPlayer, tickArena } from './rules'
import { packArena, parseArena, unpackArena } from './protocol'
it('consumes boost mass and respawns at the end of the grace period', () => {
  const arena = createArena(12)
  const player = arena.worms[0]
  const initial = player.mass
  arena.pellets = []
  tickArena(arena, [{ angle: player.angle, boost: true, respawn: false }], 1 / 30)
  expect(player.mass).toBeLessThan(initial)
  expect(unpackArena(packArena({ ...arena, worms: [player, ...arena.worms.slice(1)] })).worms[0].boosting).toBe(true)
  player.x = radius
  player.y = 0
  player.angle = 0
  tickArena(arena, [{ angle: 0, boost: false, respawn: false }], 1 / 30)
  expect(player.alive).toBe(false)
  respawnPlayer(arena)
  expect(arena.worms[0].alive).toBe(false)
  arena.time += 3
  respawnPlayer(arena)
  expect(arena.worms[0].alive).toBe(true)
})
it('keeps a full six-player snapshot below 8 KB', () => {
  const arena = createArena(17, 6, 0)
  for (const worm of arena.worms) worm.path = Array.from({ length: 158 }, () => ({ x: -1250, y: -1250 }))
  arena.worms[0].x = radius - 20
  const packet = packArena(arena)
  expect(new TextEncoder().encode(JSON.stringify(packet)).length).toBeLessThan(8000)
  expect(parseArena(packet)).not.toBeNull()
  expect(unpackArena(packet).worms).toHaveLength(6)
})
