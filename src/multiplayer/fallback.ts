import { supabase } from '../services/supabase'
import type { Room } from '../features/lobby/rooms'

export function openFallback(room: Room, expires: number, callbacks: {
  state: (peer: string, state: 'connected' | 'failed') => void
  message: (peer: string, payload: unknown, reliable: boolean) => void
}) {
  if (!supabase || room.members.length !== 2) throw new Error('UNAVAILABLE')
  const client = supabase
  const peer = room.members.find(member => member.peer !== room.me)!.peer
  const channel = client.channel('fallback:' + room.id + ':' + room.epoch, { config: { private: true } })
  let live = true
  let subscribed = false
  let lastSent = 0
  let announced = false
  let hello: ReturnType<typeof setInterval> | undefined
  const expiration = setTimeout(() => {
    close()
    callbacks.state(peer, 'failed')
  }, Math.max(0, expires - Date.now()))

  function emit(kind: string, payload?: unknown) {
    if (!live || !subscribed) return
    void channel.send({ type: 'broadcast', event: 'fallback', payload: { v: 1, from: room.me, kind, data: payload } })
      .then(result => { if (live && result !== 'ok') callbacks.state(peer, 'failed') })
      .catch(() => { if (live) callbacks.state(peer, 'failed') })
  }
  function close() {
    if (!live) return
    live = false
    clearTimeout(expiration)
    clearInterval(hello)
    void client.removeChannel(channel)
  }
  channel.on('broadcast', { event: 'fallback' }, ({ payload }) => {
    if (!live || !payload || payload.v !== 1 || payload.from !== peer) return
    if (payload.kind === 'hello' || payload.kind === 'ack') {
      if (payload.kind === 'hello') emit('ack')
      if (!announced) {
        announced = true
        clearInterval(hello)
        callbacks.state(peer, 'connected')
      }
    } else if (announced && (payload.kind === 'frame' || payload.kind === 'end')) {
      const encoded = JSON.stringify(payload.data)
      if (encoded && encoded.length <= 8192) callbacks.message(peer, payload.data, payload.kind === 'end')
    }
  })
  channel.subscribe(status => {
    if (!live) return
    if (status === 'SUBSCRIBED') {
      subscribed = true
      emit('hello')
      let tries = 0
      hello = setInterval(() => {
        if (announced || ++tries >= 6) {
          clearInterval(hello)
          if (!announced) callbacks.state(peer, 'failed')
        } else emit('hello')
      }, 800)
    } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') callbacks.state(peer, 'failed')
  })
  return {
    send(payload: unknown, reliable = false) {
      const now = performance.now()
      if (!announced || (!reliable && now - lastSent < 200)) return
      lastSent = now
      emit(reliable ? 'end' : 'frame', payload)
    },
    close,
  }
}
