import { ControlHint, GameLayout, isInteractiveControl, readGameVolume } from '../core/GameLayout'
import { useEffect, useRef, useState } from 'react'
import Phaser from 'phaser'
import { RecordForm } from '../../features/leaderboard/RecordForm'
import { useRanking } from '../../features/leaderboard/useRanking'
import { canTurn, createSnake, size, stepSnake, ticksPerSecond, vectors, type Cell, type Direction } from './rules'

const keys: Record<string, Direction> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', a: 'left', s: 'down', d: 'right' }
const controls = [['up', '↑', 'Arriba'], ['left', '←', 'Izquierda'], ['down', '↓', 'Abajo'], ['right', '→', 'Derecha']] as const
const cell = 20
const skins = {
  mint: { name: 'Menta', head: 0xb0ffca, body: 0x62df9e },
  violet: { name: 'Violeta arcade', head: 0xf3c8ff, body: 0xb98cef },
  amber: { name: 'Ámbar', head: 0xffe392, body: 0xeeb34d },
}
type Skin = keyof typeof skins
type Phase = 'idle' | 'playing' | 'paused' | 'lost' | 'won'

export default function SnakeGame() {
  const ranking = useRanking('snake:classic:v1')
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
  const [appearance, setAppearance] = useState<Skin>(() => {
    const saved = localStorage.getItem('snake-skin')
    return saved && Object.hasOwn(skins, saved) ? saved as Skin : 'mint'
  })
  const skin = useRef(skins[appearance])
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
    let burst: { cell: Cell; left: number } | null = null
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    function tone(frequency: number) {
      const context = audio.current
      const volume = readGameVolume() / 100
      if (!volume || muted.current || context?.state !== 'running') return
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(Math.max(.001, .07 * volume), context.currentTime)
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
              const x = part.x * cell
              const y = part.y * cell
              art.fillStyle(0x0d1b16, .6).fillRoundedRect(x + 2, y + 3, cell - 2, cell - 2, 5)
              art.fillStyle(index === 0 ? skin.current.head : skin.current.body, index === 0 ? 1 : .93 - (index % 3) * .08)
              art.fillRoundedRect(x + 1, y + 1, cell - 2, cell - 2, index === 0 ? 6 : 5)
              if (index === 0) {
                const direction = vectors[state.direction]
                for (const side of [-1, 1]) {
                  const eyeX = x + 10 + direction.x * 4 - direction.y * 4 * side
                  const eyeY = y + 10 + direction.y * 4 + direction.x * 4 * side
                  art.fillStyle(0xf7fff9).fillCircle(eyeX, eyeY, 2.7)
                  art.fillStyle(0x12372b).fillCircle(eyeX + direction.x, eyeY + direction.y, 1.2)
                }
              }
            })
            if (state.food) {
              const x = (state.food.x + .5) * cell
              const y = (state.food.y + .5) * cell
              art.fillStyle(0xc94764).fillCircle(x, y + 1, 7.5)
              art.fillStyle(0xff8298).fillCircle(x - 1, y, 6)
              art.fillStyle(0xfbc0a8).fillCircle(x - 3, y - 2, 1.6)
              art.fillStyle(0x78eb9d).fillEllipse(x + 2, y - 6, 7, 3.5)
            }
            if (burst && burst.left > 0) {
              const progress = 1 - burst.left / 220
              const x = (burst.cell.x + .5) * cell
              const y = (burst.cell.y + .5) * cell
              art.lineStyle(2, skin.current.head, 1 - progress).strokeCircle(x, y, 7 + 16 * progress)
            }
          }
          paint.current()
          setReady(true)
        },
        update(_time: number, delta: number) {
          if (burst && burst.left > 0) {
            burst.left = Math.max(0, burst.left - delta)
            paint.current()
          }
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
            if (!reduced && game.current.food) burst = { cell: game.current.food, left: 220 }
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

  return <div className="game-input" onKeyDown={event => {
    if (event.key === 'Escape') togglePause()
    if (isInteractiveControl(event.target)) return
    const direction = keys[event.key.length === 1 ? event.key.toLowerCase() : event.key]
    if (direction && phase.current === 'playing') {
      event.preventDefault()
      move(direction)
    }
  }}>
    <GameLayout touch={<div className="snake-pad" aria-label="Controles de dirección">{controls.map(([direction, symbol, label]) => <button key={direction} className={direction} aria-label={label} onClick={() => move(direction)}>{symbol}</button>)}</div>}
      sound mode="Clásico individual" ranked controls={<><ControlHint keys={['W','A','S','D','↑','←','↓','→']}>Girar</ControlHint><ControlHint keys={['Esc']}>Pausa</ControlHint></>} board={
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
    } panel={<>
<strong>Puntuación: {score}</strong>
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
      <label>Apariencia <select value={appearance} onChange={event => {
        const choice = event.target.value as Skin
        setAppearance(choice)
        skin.current = skins[choice]
        localStorage.setItem('snake-skin', choice)
        paint.current()
      }}>{Object.entries(skins).map(([id, item]) => <option key={id} value={id}>{item.name}</option>)}</select></label>
      <RecordForm ranking={ranking} />
      <p>Mueve la serpiente con las flechas, WASD o deslizando sobre el tablero. Cada alimento vale 10 puntos.</p>
    </>} />
  </div>
}
