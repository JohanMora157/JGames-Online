import { createRoot } from 'react-dom/client'
import PongGame from '../../../src/games/pong/PongGame'
import TankGame from '../../../src/games/tank-battle/TankGame'
import TrafficGame from '../../../src/games/traffic-racer/TrafficGame'
import ArenaGame from '../../../src/games/snake-arena/ArenaGame'
import SpaceGame from '../../../src/games/space-war/SpaceGame'
import { connectPeer, type Signal } from '../../../src/multiplayer/peer'
import type { MatchLink } from '../../../src/games/core/match'
import '../../../src/style.css'

const games = { pong: PongGame, tank: TankGame, traffic: TrafficGame, arena: ArenaGame, space: SpaceGame }
const url = new URL(window.location.href)
const host = url.searchParams.get('side') === 'host'
const game = url.searchParams.get('game') as keyof typeof games
const Component = games[game]
const signals: Signal[] = []
const listeners = new Set<(payload: unknown, peer: string) => void>()
let network = 'connecting'
let frames = 0
const remote = host ? 'guest' : 'host'
const peer = connectPeer({
  host,
  signal: message => signals.push(message),
  receive(payload) {
    frames++
    for (const callback of listeners) callback(payload, remote)
  },
  status: status => { network = status },
})
const link: MatchLink = {
  host,
  me: host ? 'host' : 'guest',
  players: ['host', 'guest'],
  send: peer.send,
  subscribe(callback) {
    listeners.add(callback)
    return () => { listeners.delete(callback) }
  },
}
declare global {
  interface Window {
    jgamesMatch: {
      pullSignals: () => Signal[]
      pushSignals: (messages: Signal[]) => void
      state: () => string
      frames: () => number
    }
  }
}
window.jgamesMatch = {
  pullSignals: () => signals.splice(0),
  pushSignals: messages => messages.forEach(message => peer.signal(message)),
  state: () => network,
  frames: () => frames,
}
window.addEventListener('pagehide', () => peer.close(), { once: true })
if (host) void peer.offer()
const root = createRoot(document.getElementById('root')!)
import.meta.hot?.dispose(() => { root.unmount(); peer.close() })
root.render(<Component online={link} />)
