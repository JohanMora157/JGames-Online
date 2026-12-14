import { describe, expect, it } from 'vitest'
import { games, loaders } from './registry'
describe('catalog', () => {
  it('exposes five unique routes and associates every loader with a catalog entry', () => {
    expect(new Set(games.map(game => game.slug)).size).toBe(5)
    expect(Object.keys(loaders).every(slug => games.some(game => game.slug === slug))).toBe(true)
  })
})
