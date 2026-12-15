export const width = 1080
export const height = 720
type Cover = { x: number; y: number; w: number; h: number; type: 'wood' | 'wall' | 'rock' }

function mirrored(cover: Cover): Cover[] {
  return [cover, { ...cover, x: width - cover.x - cover.w, y: height - cover.y - cover.h }]
}

export const maps = {
  forest: {
    title: 'Bosque', ground: 0x22352a, path: 0x35483a, cover: 0x678065,
    walls: [
      ...mirrored({ type: 'wood', x: 240, y: 130, w: 100, h: 42 }),
      ...mirrored({ type: 'wood', x: 345, y: 275, w: 46, h: 155 }),
      ...mirrored({ type: 'wood', x: 420, y: 530, w: 108, h: 45 }),
      { type: 'wood', x: 480, y: 321, w: 120, h: 78 },
    ],
  },
  base: {
    title: 'Base militar', ground: 0x212e38, path: 0x31424c, cover: 0x728591,
    walls: [
      ...mirrored({ type: 'wall', x: 345, y: 120, w: 65, h: 260 }),
      ...mirrored({ type: 'wall', x: 155, y: 535, w: 155, h: 42 }),
      { type: 'wall', x: 475, y: 310, w: 130, h: 100 },
    ],
  },
  desert: {
    title: 'Desierto', ground: 0x514132, path: 0x6e543c, cover: 0x9a7558,
    walls: [
      ...mirrored({ type: 'rock', x: 202, y: 204, w: 72, h: 64 }),
      ...mirrored({ type: 'rock', x: 295, y: 455, w: 108, h: 58 }),
      ...mirrored({ type: 'rock', x: 444, y: 175, w: 103, h: 42 }),
      { type: 'rock', x: 503, y: 321, w: 74, h: 78 },
    ],
  },
} satisfies Record<string, { title: string; ground: number; path: number; cover: number; walls: Cover[] }>

export type MapId = keyof typeof maps
export const mapIds = Object.keys(maps) as MapId[]
export const isMapId = (map: unknown): map is MapId => typeof map === 'string' && Object.hasOwn(maps, map)
export const spawnPoints = [{ x: 125, y: height / 2 }, { x: width - 125, y: height / 2 }] as const

export function blocked(map: MapId, x: number, y: number, margin: number) {
  return x < margin || y < margin || x > width - margin || y > height - margin ||
    maps[map].walls.some(wall => x > wall.x - margin && x < wall.x + wall.w + margin &&
      y > wall.y - margin && y < wall.y + wall.h + margin)
}
