const spaceOnline = import.meta.env.VITE_SPACE_BACKEND === 'true'

export const games = [
  { slug: 'snake', title: 'Snake clásico', description: 'Come, crece y encuentra espacio para una vuelta más.', modes: ['Individual'], color: '#75f4a9' },
  { slug: 'pong', title: 'Pong', description: 'Domina el rebote y encuentra el ángulo ganador.', modes: ['Individual', 'Local', 'Online'], color: '#76adff' },
  { slug: 'traffic-racer', title: 'Traffic Racer', description: 'Cambia de carril y sobrevive al tráfico.', modes: ['Individual', 'Online'], color: '#ffb66c' },
  { slug: 'tank-battle', title: 'Tank Battle', description: 'Usa la cobertura y apunta antes de disparar.', modes: ['Individual', 'Online'], color: '#ff7992' },
  { slug: 'snake-arena', title: 'Snake Arena', description: 'Crece entre rivales y disputa el control de la arena.', modes: ['Individual', 'Online'], color: '#bda1ff' },
  { slug: 'space-war', title: 'Space War', description: 'Protege el sector, supera oleadas y enfrenta a la nave insignia.', modes: spaceOnline ? ['Individual', 'Online'] : ['Individual'], color: '#75f4a9' },
] as const

export const loaders: Partial<Record<(typeof games)[number]['slug'], () => Promise<{ default: React.ComponentType }>>> = { 'space-war': () => import('./space-war/SpaceGame'), 'snake-arena': () => import('./snake-arena/ArenaGame'), 'tank-battle': () => import('./tank-battle/TankGame'), pong: () => import('./pong/PongGame'), snake: () => import('./snake/SnakeGame'), 'traffic-racer': () => import('./traffic-racer/TrafficGame') }
