import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../../services/supabase'
import { openFallback } from '../../multiplayer/fallback'
import { openRoomTransport } from '../../multiplayer/roomTransport'
import type { MatchLink } from '../../games/core/match'
import { maps, mapIds } from '../../games/tank-battle/maps'
import type { Room } from './rooms'

const adapters = {
  'space-war': lazy(() => import('../../games/space-war/SpaceGame')),
  pong: lazy(() => import('../../games/pong/PongGame')),
  'traffic-racer': lazy(() => import('../../games/traffic-racer/TrafficGame')),
  'tank-battle': lazy(() => import('../../games/tank-battle/TankGame')),
  'snake-arena': lazy(() => import('../../games/snake-arena/ArenaGame')),
}

export function OnlineSession({ room, start, rematch, busy }: {
  room: Room; start: () => void; rematch: () => void; busy: boolean
}) {
  const [network, setNetwork] = useState<Record<string, string>>({})
  const [ended, setEnded] = useState(false)
  const [preset, setPreset] = useState('random')
  const [lease, setLease] = useState<number | null>(null)
  const [fallbackNotice, setFallbackNotice] = useState('')
  const fallbackAllowed = import.meta.env.VITE_REALTIME_FALLBACK === 'true' && room.members.length === 2 && (room.game === 'pong' || room.game === 'traffic-racer')
  const transport = useRef<ReturnType<typeof openRoomTransport> | null>(null)
  const receiver = useRef<((payload: unknown, peer: string) => void) | null>(null)
  const roomId = room.id
  const epoch = room.epoch
  const me = room.me
  const host = room.host
  const rosterKey = (room.roster ?? room.members).map(member => member.peer).join(',')
  const networkRef = useRef(network)
  useEffect(() => { networkRef.current = network }, [network])
  const roomDetails = useRef(room)
  useEffect(() => { roomDetails.current = room }, [room])
  useEffect(() => {
    if (rosterKey.split(',').length < 2) return
    const events: Parameters<typeof openRoomTransport>[1] = {
      state(peer, state) { setNetwork(current => ({ ...current, [peer]: state })) },
      message(peer, value) { receiver.current?.(value, peer) },
    }
    const connection = lease === null
      ? openRoomTransport(roomDetails.current, events)
      : openFallback(roomDetails.current, lease, events)
    transport.current = connection
    return () => { transport.current = null; connection.close() }
  }, [roomId, epoch, me, host, rosterKey, lease])

  const link = useMemo<MatchLink>(() => ({
    host: me === host,
    preset,
    me,
    players: rosterKey.split(','),
    present(peer) { return networkRef.current[peer] !== 'failed' && roomDetails.current.members.some(member => member.peer === peer) },
    send(payload, reliable) { transport.current?.send(payload, reliable) },
    subscribe(callback) {
      receiver.current = callback
      return () => { receiver.current = null }
    },
  }), [me, host, rosterKey, preset])
  const peers = (room.roster ?? room.members).filter(member => room.me === room.host ? member.peer !== room.me : member.peer === room.host)
  const failed = peers.some(member => network[member.peer] === 'failed')
  const connected = peers.length >= 1 && peers.every(member => network[member.peer] === 'connected')
  const canContinueAsHost = room.me === room.host && peers.length > 0 && peers.every(member => network[member.peer])
  const playing = room.status === 'playing' && (connected || (canContinueAsHost && !lease))
  const code = room.code
  useEffect(() => {
    if (!fallbackAllowed || !failed || lease || !supabase) return
    const client = supabase
    let cancelled = false
    async function refresh() {
      const { data } = await client.rpc('room_fallback_status', { p_code: code })
      if (!cancelled && typeof data === 'string') {
        setNetwork({})
        setLease(Date.parse(data))
      }
    }
    const timer = setInterval(() => void refresh(), 2000)
    return () => { cancelled = true; clearInterval(timer) }
  }, [code, failed, fallbackAllowed, lease])
  async function reserve() {
    if (!supabase) return
    const { data } = await supabase.rpc('reserve_room_fallback', { p_code: code })
    if (typeof data !== 'string') { setFallbackNotice('La conexión limitada no está disponible.'); return }
    setNetwork({})
    setLease(Date.parse(data))
  }
  const Game = adapters[room.game]
  return <>
    {room.status === 'playing' && peers.length === 0 && <p role="status">El otro jugador salió de la sala.</p>}
    {failed && <p role="status">{lease ? 'La conexión limitada terminó.' : 'La conexión directa falló.'} Puedes volver a juegos y usar el modo local.</p>}
    {fallbackAllowed && failed && !lease && room.me === room.host && room.status === 'waiting' && <button onClick={() => void reserve()}>Probar conexión limitada</button>}
    {fallbackNotice && <p role="status">{fallbackNotice}</p>}
    {!failed && peers.length > 0 && <p>{lease ? (connected ? 'Conexión limitada · hasta 5 minutos' : 'Estableciendo conexión limitada…') : connected ? 'Conexión directa lista' : 'Estableciendo conexión directa…'}</p>}
    {room.status === 'waiting' && room.me === room.host && room.game === 'tank-battle' && <label>Mapa <select value={preset} onChange={event => setPreset(event.target.value)}>
      <option value="random">Aleatorio</option>
      {mapIds.map(id => <option key={id} value={id}>{maps[id].title}</option>)}
    </select></label>}
    {room.status === 'waiting' && room.me === room.host && <button disabled={busy || !connected || !room.members.every(member => member.ready)} onClick={start}>Iniciar partida</button>}
    {playing && <Suspense fallback={<p role="status">Cargando partida…</p>}>
      <Game online={link} onEnd={() => setEnded(true)} />
    </Suspense>}
    {room.status === 'playing' && room.me === room.host && (ended || (!playing && failed) || peers.length === 0) && <button disabled={busy} onClick={rematch}>Volver al lobby</button>}
  </>
}
