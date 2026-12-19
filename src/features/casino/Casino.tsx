import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../../services/supabase'
import { useArcadeAudio } from '../../games/core/useArcadeAudio'
import { begin, command, boards, messages, money, type Snapshot, type Command, type Session } from './api'
import Rank from './Rank'
import { readGameVolume } from '../../games/core/GameLayout'
import './casino.css'

import { Lobby, Seats } from './Tables'
const Poker = lazy(() => import('./Poker'))
const Blackjack = lazy(() => import('./Blackjack'))
const Roulette = lazy(() => import('./Roulette'))
const Solo = lazy(() => import('./Solo'))
const root = '/casino'
const clock = (ms: number) => Math.max(0, Math.floor(ms / 60000)) + ' min'

function Summary({ s }: { s: Session }) {
  return (
    <section className="c-panel">
      <h1>Resumen</h1>
      <p>
        {s.nick} ·{' '}
        {s.reason === 'idle'
          ? 'Cierre por inactividad'
          : s.reason === 'empty'
            ? 'Saldo inferior al mínimo'
            : 'Cierre voluntario'}{' '}
        · {clock(Date.parse(s.ended!) - Date.parse(s.started))}
      </p>
      <h2>Saldo final {money(s.balance)}</h2>
      <p>
        Inicio 50.000 · Variación {money(s.balance - 50000)} · Máximo {money(s.peak)}
      </p>
      <p>
        {s.rounds} rondas · {s.wins} victorias · {s.losses} pérdidas · {s.rounds - s.wins - s.losses} empates
      </p>
      <p>Mejor jugada {s.best ? boards[s.best_game] + ' · ' + money(s.best) : 'sin ganancia positiva'}</p>
      <p>{s.position ? 'Puesto general al cerrar · ' + s.position : 'Sin puesto general al cerrar'}</p>
      <div className="c-row">
        <Link to={root + '/jugar/dice'}>Nueva sesión</Link>
        <Link to={root + '/clasificaciones'}>Ver ranking</Link>
        <Link to="/">Volver a Arcade</Link>
      </div>
    </section>
  )
}

export default function Casino() {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const [state, update] = useState<Snapshot>()
  const [busy, wait] = useState(true)
  const [error, notice] = useState('')
  const [time, tick] = useState(Date.now)
  const [volume, changeVolume] = useState(readGameVolume)
  const [skippable, showSkip] = useState(false)
  const surface = useRef<HTMLElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const lock = useRef(false)
  const offset = useRef(0)
  const audio = useArcadeAudio()
  const s = state?.session
  const active = s && !s.ended ? s : null
  const board = new URLSearchParams(search).get('juego') || 'general'
  const invite = pathname.startsWith('/casino/sala/') ? pathname.split('/')[3] : ''
  const lobby = pathname.startsWith('/casino/mesas/')
  const game = pathname.split('/')[3]
  const games = Object.keys(boards).slice(1)
  const remaining = active ? Date.parse(active.expires) - time : Infinity

  const accept = useCallback((data: Snapshot) => {
    if (data.now) {
      offset.current = Date.parse(data.now) - Date.now()
      tick(Date.parse(data.now))
      update(data)
    }
    notice(data.error ? messages[data.error] || 'Solicitud rechazada. Comprueba los datos.' : '')
  }, [])
  const round = s?.rounds
  useEffect(() => {
    const controls = surface.current
    const timer = setTimeout(() => {
      const animations =
        controls?.getAnimations({ subtree: true }).filter((a) => a.playState === 'running') ?? []
      showSkip(animations.length > 0)
    }, 80)
    const hide = setTimeout(() => showSkip(false), 2100)
    return () => {
      clearTimeout(timer)
      clearTimeout(hide)
    }
  }, [round, pathname])
  const refresh = useCallback(async () => {
    if (lock.current) return
    lock.current = true
    wait(true)
    try {
      if (!supabase) throw Error()
      const current = await supabase.auth.getSession()
      if (current.error) throw Error()
      if (current.data.session) {
        const data = await command({})
        accept(data)
      } else notice('')
    } catch {
      notice('No se pudo consultar tu sesión.')
    } finally {
      lock.current = false
      wait(false)
    }
  }, [accept])
  useEffect(() => {
    const sync = () => {
      if (!document.hidden) void refresh()
    }
    const syncFromTab = (event: StorageEvent) => {
      if (event.key === 'jgames-revision') sync()
    }
    window.addEventListener('storage', syncFromTab)
    const timer = setTimeout(sync, 0)
    const interval = setInterval(() => tick(Date.now() + offset.current), 1000)
    window.addEventListener('online', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      clearTimeout(timer)
      clearInterval(interval)
      window.removeEventListener('storage', syncFromTab)
      window.removeEventListener('online', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [refresh])
  useEffect(() => {
    if (!active) return
    if (active.closing) return
    const timer = setTimeout(
      () => void refresh(),
      Math.max(500, Date.parse(active.expires) - Date.now() - offset.current + 100),
    )
    return () => clearTimeout(timer)
  }, [active, refresh])
  const topic = active?.table?.topic
  const deadline = active?.table?.due
  useEffect(() => {
    if (!topic || !supabase) return
    const db = supabase
    const channel = db
      .channel('casino:' + topic, { config: { private: true } })
      .on('broadcast', { event: 'changed' }, () => void refresh())
      .subscribe()
    const poll = setInterval(() => {
      if (!document.hidden) void refresh()
    }, 15000)
    const due = deadline
      ? setTimeout(
          () => void refresh(),
          Math.max(200, Date.parse(deadline) - Date.now() - offset.current + 120),
        )
      : undefined
    return () => {
      clearInterval(poll)
      clearTimeout(due)
      void db.removeChannel(channel)
    }
  }, [topic, deadline, refresh])
  async function send(payload: Command) {
    if (lock.current) return
    lock.current = true
    wait(true)
    notice('')
    audio.activate()
    const cmd = { ...payload, key: crypto.randomUUID(), id: active?.id, rev: active?.rev }
    try {
      const data =
        payload.op === 'start'
          ? await begin(String(payload.nick))
          : await command(cmd).catch(() => command(cmd))
      accept(data)
      if (data.session?.ended) navigate(root + '/resumen')
      else if (payload.op === 'leave' && !data.session?.table) navigate(root)
      else if (payload.op === 'enter' && data.session?.table)
        navigate(root + '/sala/' + data.session.table.code)
      if (!data.error) {
        localStorage.setItem('jgames-revision', crypto.randomUUID())
        const pitches: Record<string, number> = {
          dice: 210,
          slots: 580,
          plinko: 460,
          mines: 320,
          reveal: 650,
          roulette: 270,
          card: 245,
          poker: 290,
        }
        audio.tone(pitches[String(payload.op)] ?? 360, 0.09)
      }
    } catch {
      notice('Sin conexión. Comprueba tu última jugada antes de continuar.')
    } finally {
      setTimeout(() => {
        lock.current = false
        wait(false)
      }, 450)
    }
  }
  const blocked = busy || !!error || remaining <= 0 || !!active?.closing
  return (
    <article className="casino" ref={surface}>
      <div className="c-row">
        <Link to="/">← Arcade</Link>
        <Link to={root}>Casino</Link>
        <Link to={root + '/clasificaciones'}>Top 10</Link>
        {active?.table && active.table.visibility !== 'solo' && (
          <button disabled={busy} onClick={refresh}>
            Sincronizar mesa
          </button>
        )}
        <details className="volume">
          <summary>Volumen</summary>
          <input
            aria-label="Volumen"
            type="range"
            min="0"
            max="100"
            value={volume}
            onChange={(e) => {
              const next = Number(e.target.value)
              changeVolume(next)
              localStorage.setItem('jgames-volume', String(next))
            }}
          />
        </details>
        <button onClick={audio.toggle}>{audio.muted ? 'Activar sonido' : 'Silenciar'}</button>
      </div>
      <div className="c-bar">
        <b>COP virtuales · Sin valor real</b>
        {active ? (
          <>
            <span>
              {active.nick} · {clock(time - Date.parse(active.started))}
            </span>
            <strong>Saldo {money(active.balance)}</strong>
            {active.pending && (
              <Link to="/casino/jugar/mines">Continuar Minas · Reserva {money(active.reserved)}</Link>
            )}
            <button disabled={blocked} onClick={() => dialog.current?.showModal()}>
              Finalizar sesión
            </button>
          </>
        ) : (
          s && <Link to={root + '/resumen'}>Último resumen</Link>
        )}
      </div>
      {active && remaining < 120000 && (
        <div>
          Tu sesión está por vencer.{' '}
          <button disabled={blocked} onClick={() => send({ op: 'continue' })}>
            Seguir jugando
          </button>
        </div>
      )}
      {error && (
        <p role="alert">
          {error}{' '}
          <button disabled={busy} onClick={refresh}>
            Sincronizar
          </button>
        </p>
      )}
      <div className="round-feedback">
        {busy && <small role="status">Confirmando con el servidor…</small>}
        {skippable && (
          <button
            onClick={() => {
              surface.current?.getAnimations({ subtree: true }).forEach((a) => a.finish())
              showSkip(false)
            }}
          >
            Saltar animación
          </button>
        )}
      </div>
      {s?.ended && s.reason !== 'manual' && pathname !== root + '/resumen' && (
        <p role="status">
          {s.reason === 'idle'
            ? 'Tu sesión terminó por inactividad.'
            : 'Tu saldo quedó por debajo del mínimo.'}{' '}
          <Link to={root + '/resumen'}>Ver resumen</Link>
        </p>
      )}
      {pathname === root + '/clasificaciones' ? (
        <Rank key={board} board={Object.hasOwn(boards, board) ? board : 'general'} />
      ) : pathname === root + '/resumen' ? (
        s?.ended ? (
          <Summary s={s} />
        ) : (
          <p>{busy ? 'Consultando…' : 'Sin resumen disponible.'}</p>
        )
      ) : active?.table ? (
        <>
          {active.table.visibility !== 'solo' && <Seats s={active} time={time} busy={blocked} send={send} />}
          <Suspense fallback="Cargando mesa…">
            {active.table.game === 'poker' ? (
              <Poker s={active} send={send} busy={blocked} />
            ) : active.table.game === 'blackjack' ? (
              <Blackjack s={active} send={send} busy={blocked} />
            ) : (
              <Roulette s={active} send={send} busy={blocked} />
            )}
          </Suspense>
        </>
      ) : (pathname === root + '/jugar/' + game && games.includes(game)) ||
        invite ||
        (lobby && ['blackjack', 'roulette', 'poker'].includes(game)) ? (
        active ? (
          active.pending && game !== 'mines' ? (
            <p>Tienes una partida pendiente en Minas. Termínala antes de jugar otra ronda.</p>
          ) : lobby || invite || game === 'poker' ? (
            <Lobby game={game} invite={invite} send={send} busy={blocked} />
          ) : (
            <Suspense fallback="Cargando mesa…">
              {game === 'blackjack' ? (
                <Blackjack s={active} send={send} busy={blocked} />
              ) : game === 'roulette' ? (
                <Roulette s={active} send={send} busy={blocked} />
              ) : (
                <Solo key={game} game={game} s={active} busy={blocked} send={send} />
              )}
            </Suspense>
          )
        ) : (
          <form
            className="c-panel"
            onSubmit={(e) => {
              e.preventDefault()
              void send({ op: 'start', nick: new FormData(e.currentTarget).get('nick') })
            }}
          >
            <h1>¿Cómo quieres aparecer en el ranking?</h1>
            <p>Usa un apodo. Si clasificas, será público.</p>
            <input
              required
              name="nick"
              aria-label="Apodo"
              placeholder="Tu apodo"
              maxLength={24}
              autoComplete="off"
            />
            <button className="c-primary" disabled={busy || !supabase}>
              Comenzar con 50.000 COP virtuales
            </button>
            <small>
              Tras 30 minutos sin jugar, la sesión se cierra. Borrar los datos del navegador puede impedir
              recuperarla.
            </small>
          </form>
        )
      ) : (
        <>
          <div className="c-title">
            <h1>Casino</h1>
            <p>Una sesión, un saldo. Solo fichas gratuitas.</p>
          </div>
          <div className="c-grid">
            {games.map((id) => (
              <div key={id} className="casino-card">
                <Link className="c-cover" to={root + (id === 'poker' ? '/mesas/' : '/jugar/') + id}>
                  <img src={'/casino/' + id + '.svg'} alt="" width="640" height="360" />
                  <div>
                    <small>
                      {id === 'poker'
                        ? 'Online · 2–6'
                        : id === 'roulette' || id === 'blackjack'
                          ? 'Individual y online'
                          : 'Individual'}
                    </small>
                    <strong>{boards[id]}</strong>
                    <b>{id === 'poker' ? 'Mesas' : 'Jugar'} →</b>
                  </div>
                </Link>
                {['blackjack', 'roulette'].includes(id) && (
                  <Link className="online-link" to={'/casino/mesas/' + id}>
                    Mesas online →
                  </Link>
                )}
              </div>
            ))}
            <Link className="hall" to="/casino/clasificaciones">
              <span>✦</span>
              <strong>Salón de récords</strong>
              <small>General y por juego →</small>
            </Link>
          </div>
        </>
      )}
      <dialog ref={dialog}>
        <h2>¿Finalizar sesión?</h2>
        <p>Tu saldo final será el que cuenta para la clasificación general.</p>
        <div className="c-row">
          <button onClick={() => dialog.current?.close()}>Cancelar</button>
          <button
            disabled={blocked}
            onClick={() => {
              dialog.current?.close()
              void send({ op: 'finish' })
            }}
          >
            Confirmar cierre
          </button>
        </div>
      </dialog>
    </article>
  )
}
