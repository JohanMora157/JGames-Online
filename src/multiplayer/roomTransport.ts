import { supabase } from '../services/supabase'
import type { Room } from '../features/lobby/rooms'
import { connectPeer, parseSignal, type Signal } from './peer'

const iceUrl = import.meta.env.VITE_WEBRTC_STUN_URL ?? 'stun:stun.cloudflare.com:3478'
type Connection = ReturnType<typeof connectPeer>
type Wire = { v: 1; from: string; to: string; signal: Signal | 'hello' }
export function openRoomTransport(room: Room, callbacks: {
  state: (peer: string, state: 'connected' | 'failed') => void
  message: (peer: string, payload: unknown, reliable: boolean) => void
}) {
  if (!supabase) throw new Error('UNAVAILABLE')
  const client = supabase
  const host = room.me === room.host
  const channel = client.channel('room:' + room.id + ':' + room.epoch, { config: { private: true } })
  const connections = new Map<string, Connection>()
  const allowed = new Set(room.members.filter(member => member.peer !== room.me).map(member => member.peer))
  let active = true
  let hello: ReturnType<typeof setInterval> | undefined
  let tries = 0
  function send(to: string, signal: Wire['signal']) {
    if (!active) return
    const payload: Wire = { v: 1, from: room.me, to, signal }
    void channel.send({ type: 'broadcast', event: 'signal', payload }).catch(() => callbacks.state(to, 'failed'))
  }
  function add(peer: string) {
    const connection = connectPeer({
      host, iceServers: iceUrl?.startsWith('stun:') ? [{ urls: iceUrl }] : [],
      signal: signal => send(peer, signal),
      receive: (payload, reliable) => callbacks.message(peer, payload, reliable),
      status(state) { if (!host) clearInterval(hello); callbacks.state(peer, state) },
    })
    connections.set(peer, connection)
    return connection
  }
  channel.on('broadcast', { event: 'signal' }, ({ payload }: { payload: unknown }) => {
    if (!active || !payload || typeof payload !== 'object') return
    const wire = payload as Partial<Wire>
    if (wire.v !== 1 || wire.to !== room.me || !wire.from || !allowed.has(wire.from) || (!host && wire.from !== room.host)) return
    if (wire.signal === 'hello') {
      if (host && !connections.has(wire.from)) void add(wire.from).offer()
      return
    }
    const signal = parseSignal(wire.signal)
    if (!signal) return
    const connection = connections.get(wire.from)
    if (connection) connection.signal(signal)
  })
  channel.subscribe(status => {
    if (!active) return
    if (status === 'SUBSCRIBED' && !host && !connections.has(room.host)) {
      add(room.host)
      send(room.host, 'hello')
      hello = setInterval(() => {
        if (++tries < 5) send(room.host, 'hello')
        else clearInterval(hello)
      }, 1000)
    } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
      for (const peer of allowed) callbacks.state(peer, 'failed')
    }
  })
  return {
    send(payload: unknown, reliable = false) {
      for (const connection of connections.values()) connection.send(payload, reliable)
    },
    close() {
      active = false
      clearInterval(hello)
      for (const connection of connections.values()) connection.close()
      connections.clear()
      void client.removeChannel(channel)
    },
  }
}
