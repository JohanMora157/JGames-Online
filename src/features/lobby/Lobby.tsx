import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { OnlineSession } from './OnlineSession'
import { activeRoom, lobby, listRooms, roomError, type MultiplayerGame, type PublicRoom, type Room } from './rooms'

export function RoomBrowser({ game }: { game: MultiplayerGame }) {
  const [resumeRoom, setResumeRoom] = useState<Room | null>(null)
  const [rooms, setRooms] = useState<PublicRoom[] | null>(null)
  const [status, setStatus] = useState('')
  const [alias, setAlias] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()

  async function create(visibility: 'public' | 'private', quick = false) {
    setBusy(true)
    setStatus('')
    try {
      const room = await lobby(quick ? 'quick' : 'create', { game, visibility, alias })
      if (room) navigate('/room/' + room.code, { state: { room } })
    } catch (error) {
      setStatus(roomError(error))
      if (error instanceof Error && error.message === 'ACTIVE_ROOM') setResumeRoom(await activeRoom())
    }
    finally { setBusy(false) }
  }

  return <section className="score-board">
    <h2>Jugar en línea</h2>
    <p>La conexión directa puede compartir tu dirección de red con los otros jugadores de la sala.</p>
    <label>Alias opcional <input maxLength={24} value={alias} onChange={event => setAlias(event.target.value)} /></label>
    <div className="filters">
      <button disabled={busy} onClick={() => void create('public', true)}>Partida rápida</button>
      <button disabled={busy} onClick={() => void create('public')}>Crear pública</button>
      <button disabled={busy} onClick={() => void create('private')}>Crear privada</button>
    </div>
    <form onSubmit={event => {
      event.preventDefault()
      navigate('/room/' + code.toUpperCase(), { state: { alias } })
    }}>
      <label>Código de sala <input value={code} onChange={event => setCode(event.target.value)} required pattern="[A-HJ-NP-Za-hj-np-z2-9]{8}" maxLength={8} /></label>
      <button>Unirse</button>
    </form>
    <button disabled={busy} onClick={async () => {
      setBusy(true)
      setStatus('')
      try { setRooms(await listRooms(game)) } catch (error) { setStatus(roomError(error)) }
      finally { setBusy(false) }
    }}>Buscar salas públicas</button>
    {rooms && (rooms.length ? <ul>{rooms.map(room => <li key={room.code}>
      <Link state={{ alias }} to={'/room/' + room.code}>{room.code} · {room.players}/{room.capacity} jugadores</Link>
    </li>)}</ul> : <p>No hay salas públicas disponibles.</p>)}
    {status && <p role="status">{status}</p>}
    {resumeRoom && <Link to={'/room/' + resumeRoom.code} state={{ room: resumeRoom }}>Volver a mi sala</Link>}
  </section>
}

function updateMembership(previous: Room | null, snapshot: Room | null) {
  const sameRound = !!previous && !!snapshot && previous.id === snapshot.id && previous.epoch === snapshot.epoch
  if (previous && snapshot && snapshot.epoch < previous.epoch) return previous
  if (sameRound && previous.status === 'playing' && snapshot.status === 'waiting') return previous
  if (snapshot?.status === 'playing') {
    return { ...snapshot, roster: sameRound ? previous.roster ?? snapshot.members : snapshot.members }
  }
  return snapshot
}

export default function RoomPage() {
  const { code = '' } = useParams()
  const location = useLocation()
  const [room, setRoom] = useState<Room | null>(() => location.state?.room?.code === code ? location.state.room : null)
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()

  const roomId = room?.id
  const roomStatus = room?.status
  useEffect(() => {
    if (!roomId || roomStatus === 'closed') return
    let closed = false
    let timer: ReturnType<typeof setTimeout>
    let lastHeartbeat = 0
    async function update() {
      try {
        const now = Date.now()
        const heartbeat = now - lastHeartbeat > 45_000
        const snapshot = await lobby(heartbeat ? 'heartbeat' : 'get', { code })
        if (closed) return
        if (heartbeat) lastHeartbeat = now
        setRoom(previous => updateMembership(previous, snapshot))
      } catch (error) {
        if (!closed) setNotice(roomError(error))
      }
      if (!closed) timer = setTimeout(() => void update(), 4000)
    }
    timer = setTimeout(() => void update(), 4000)
    return () => { closed = true; clearTimeout(timer) }
  }, [code, roomStatus, roomId])

  async function action(name: string, ready?: boolean, leaveTarget?: string) {
    setBusy(true)
    setNotice('')
    try {
      const snapshot = await lobby(name, { code, ready, alias: location.state?.alias })
      setRoom(previous => updateMembership(previous, snapshot))
      if (name === 'leave') navigate(leaveTarget ?? '/games/' + room?.game)
    } catch (error) { setNotice(roomError(error)) }
    finally { setBusy(false) }
  }
  const me = room?.members.find(member => member.peer === room.me)
  return <section className="game"><Link to="/" onClick={event => {
    if (room && room.status !== 'closed') { event.preventDefault(); if (!busy) void action('leave', undefined, '/') }
  }}>← Juegos</Link><h1>Sala {code.toUpperCase()}</h1>
    {room ? <>
      <p>{room.visibility === 'private' ? 'Privada' : 'Pública'} · {room.members.length}/{room.capacity} jugadores</p>
      <ul>{room.members.map(member => <li key={member.peer}>{member.alias} {room.host === member.peer ? '· Anfitrión' : ''} {member.ready ? '· Listo' : ''}</li>)}</ul>
      {room.status === 'closed' ? <p role="status">El anfitrión cerró la sala.</p> : <div className="filters">
        {room.status === 'waiting' && <button disabled={busy} onClick={() => void action('ready', !me?.ready)}>{me?.ready ? 'Cancelar listo' : 'Estoy listo'}</button>}
        <button onClick={async () => {
          try { await navigator.clipboard.writeText(window.location.href); setNotice('Enlace copiado.') }
          catch { setNotice('Copia el enlace desde la barra de direcciones.') }
        }}>Copiar enlace</button>
        <button disabled={busy} onClick={() => void action('leave')}>Salir de la sala</button>
      </div>}
      {room.status !== 'closed' && <OnlineSession key={room.id + ':' + room.epoch + ':' + (room.roster ?? room.members).map(member => member.peer).join(',')} room={room} busy={busy} start={() => void action('start')} rematch={() => void action('rematch')} />}
    </> : <>
      <p>Al conectar una partida en línea, los jugadores pueden conocer tu dirección de red.</p>
      <button disabled={busy} onClick={() => void action('join')}>{busy ? 'Uniendo…' : 'Entrar en la sala'}</button>
    </>}
    {notice && <p role="status">{notice}</p>}
  </section>
}
