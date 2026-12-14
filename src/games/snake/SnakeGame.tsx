import { useEffect, useRef, useState } from 'react'
import Phaser from 'phaser'
import { useSnakeRanking } from '../../features/leaderboard/useSnakeRanking'
import { canTurn, createSnake, size, stepSnake, ticksPerSecond, type Direction } from './rules'

const keys: Record<string, Direction> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', a: 'left', s: 'down', d: 'right' }
const controls = [['up', '↑', 'Arriba'], ['left', '←', 'Izquierda'], ['down', '↓', 'Abajo'], ['right', '→', 'Derecha']] as const
const cell = 20
type Phase = 'idle' | 'playing' | 'paused' | 'lost' | 'won'

export default function SnakeGame() {
  const ranking = useSnakeRanking()
  const { log, finish } = ranking
  const rankEvents = useRef({ log, finish })
  useEffect(() => { rankEvents.current = { log, finish } }, [log, finish])
  const board = useRef<HTMLDivElement>(null)
  const game = useRef(createSnake(0))
  const turns = useRef<Direction[]>([])
  const phase = useRef<Phase>('idle')
  const paint = useRef(() => {})
  const audio = useRef<AudioContext | null>(null)
  const muted = useRef(localStorage.getItem('jgames-muted') === 'true')
  const [view, setView] = useState<Phase>('idle')
  const [score, setScore] = useState(0)
  const [mute, setMute] = useState(muted.current)
  const [ready, setReady] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const swipe = useRef<{ x: number; y: number } | null>(null)

  function move(direction: Direction) {
    if (phase.current !== 'playing') return
    const last = turns.current.at(-1) ?? game.current.direction
    if (turns.current.length < 2 && canTurn(last, direction)) turns.current.push(direction)
  }

  function togglePause() {
    if (phase.current !== 'playing' && phase.current !== 'paused') return
    phase.current = phase.current === 'playing' ? 'paused' : 'playing'
    turns.current = []
    setView(phase.current)
  }

  async function start() {
    if (!muted.current && window.AudioContext) {
      audio.current ??= new AudioContext()
      void audio.current.resume().catch(() => {})
    }
    phase.current = 'idle'
    turns.current = []
    const seed = await ranking.start()
    if (seed === undefined) return
    game.current = createSnake(seed)
    phase.current = 'playing'
    turns.current = []
    setView('playing')
    setScore(0)
    setAttempt(value => value + 1)
    paint.current()
    board.current?.focus()
  }

  useEffect(() => {
    let elapsed = 0
    function tone(frequency: number) {
      const context = audio.current
      if (muted.current || context?.state !== 'running') return
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0.07, context.currentTime)
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.15)
      oscillator.connect(gain).connect(context.destination)
      oscillator.start()
      oscillator.stop(context.currentTime + 0.16)
    }
    const instance = new Phaser.Game({
      type: Phaser.WEBGL,
      parent: board.current!,
      width: size * cell,
      height: size * cell,
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      backgroundColor: '#12231f',
      scene: {
        create(this: Phaser.Scene) {
          const art = this.add.graphics()
          paint.current = () => {
            const state = game.current
            art.clear()
            art.lineStyle(1, 0x243e35)
            for (let i = 1; i < size; i++) {
              art.lineBetween(i * cell, 0, i * cell, size * cell)
              art.lineBetween(0, i * cell, size * cell, i * cell)
            }
            state.body.forEach((part, index) => {
              art.fillStyle(index === 0 ? 0xb0ffca : 0x62df9e)
              art.fillRoundedRect(part.x * cell + 1, part.y * cell + 1, cell - 2, cell - 2, 5)
            })
            if (state.food) {
              art.fillStyle(0xff809a)
              art.fillCircle((state.food.x + .5) * cell, (state.food.y + .5) * cell, 7)
            }
          }
          paint.current()
          setReady(true)
        },
        update(_time: number, delta: number) {
          if (phase.current !== 'playing') {
            elapsed = 0
            return
          }
          elapsed += delta
          const interval = 1000 / ticksPerSecond(game.current.score)
          if (elapsed < interval) return
          elapsed -= interval
          const turn = turns.current.shift()
          const next = stepSnake(game.current, turn)
          if (turn) rankEvents.current.log({ tick: next.tick, direction: turn })
          if (game.current.score !== next.score) {
            setScore(next.score)
            tone(640)
          }
          game.current = next
          if (next.status !== 'active') {
            phase.current = next.status
            setView(next.status)
            void rankEvents.current.finish(next.score, next.tick)
            if (next.status === 'lost') tone(180)
          }
          paint.current()
        },
      },
    })
    function blur() {
      if (phase.current === 'playing') {
        phase.current = 'paused'
        turns.current = []
        setView('paused')
      }
    }
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('blur', blur)
      instance.destroy(true)
      paint.current = () => {}
      const context = audio.current
      audio.current = null
      if (context) void context.close().catch(() => {})
    }
  }, [])

  return <div className="snake-layout" onKeyDown={event => {
    if (event.key === 'Escape') togglePause()
    const direction = keys[event.key.length === 1 ? event.key.toLowerCase() : event.key]
    if (direction && phase.current === 'playing') {
      event.preventDefault()
      move(direction)
    }
  }}>
    <div ref={board} className="snake-board" tabIndex={0} aria-label="Tablero de Snake" data-attempt={attempt}
      onPointerDown={event => {
        swipe.current = { x: event.clientX, y: event.clientY }
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerCancel={() => { swipe.current = null }}
      onPointerUp={event => {
        const origin = swipe.current
        swipe.current = null
        if (!origin) return
        const x = event.clientX - origin.x
        const y = event.clientY - origin.y
        if (Math.max(Math.abs(x), Math.abs(y)) < 16) return
        move(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : (y > 0 ? 'down' : 'up'))
      }} />
    <aside className="snake-panel"><strong>Puntuación: {score}</strong>
      <p role="status">{!ready ? 'Preparando tablero…' : { idle: 'Listo para jugar', playing: 'En partida', paused: 'En pausa', lost: 'Fin de la partida', won: '¡Tablero completo!' }[view]}</p>
      <div className="filters">
        <button onClick={start} disabled={!ready || ranking.starting}>{view === 'idle' ? 'Jugar' : 'Reiniciar'}</button>
        {(view === 'playing' || view === 'paused') && <button onClick={togglePause}>{view === 'paused' ? 'Continuar' : 'Pausar'}</button>}
        <button aria-pressed={mute} onClick={() => {
          muted.current = !muted.current
          localStorage.setItem('jgames-muted', String(muted.current))
          setMute(muted.current)
          if (!muted.current && window.AudioContext) {
            audio.current ??= new AudioContext()
            void audio.current.resume().catch(() => {})
          }
        }}>Silencio</button>
      </div>
      {(ranking.status === 'eligible' || ranking.status === 'saving') && <form onSubmit={event => { event.preventDefault(); void ranking.save() }}>
        <label>Nombre para el top 10 <input required maxLength={24} value={ranking.nickname} onChange={event => ranking.setNickname(event.target.value)} /></label>
        <button disabled={ranking.status === 'saving' || !/^[\p{L}\p{N}_ -]{1,24}$/u.test(ranking.nickname.trim().normalize('NFC'))}>Guardar</button>
        <button type="button" disabled={ranking.status === 'saving'} onClick={ranking.omit}>Omitir</button>
      </form>}
      {ranking.status === 'checking' && <p role="status">Comprobando el récord…</p>}
      {ranking.status === 'saved' && <p role="status">Récord guardado.</p>}
      {ranking.status === 'not_eligible' && <p role="status">La puntuación ya no entra en el top 10.</p>}
      {ranking.status === 'unavailable' && <p role="status">No se pudo comprobar o guardar el récord. {ranking.canRetry && <button onClick={ranking.retry}>Reintentar</button>}</p>}
      <p>Mueve la serpiente con las flechas, WASD o deslizando sobre el tablero. Cada alimento vale 10 puntos.</p>
      <div className="snake-pad" aria-label="Controles de dirección">{controls.map(([direction, symbol, label]) => <button key={direction} className={direction} aria-label={label} onClick={() => move(direction)}>{symbol}</button>)}</div>
    </aside>
  </div>
}
