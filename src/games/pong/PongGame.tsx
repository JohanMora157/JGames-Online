import { ControlHint, GameLayout, isInteractiveControl } from '../core/GameLayout'
import { useEffect, useRef, useState } from 'react'
import { useStage } from '../core/useStage'
import { useArcadeAudio } from '../core/useArcadeAudio'
import { botPaddle, createPong, height, stepPong, width, type Pong } from './rules'

import type { MatchProps } from '../core/match'

const targetsByKey = { w: [0, -1], s: [0, 1], ArrowUp: [1, -1], ArrowDown: [1, 1] } as const

function isFrame(value: unknown): value is Pong {
  if (!value || typeof value !== 'object') return false
  const frame = value as Pong
  return Array.isArray(frame.paddles) && frame.paddles.length === 2 && frame.paddles.every(y => Number.isFinite(y) && y >= 0 && y <= height) &&
    Array.isArray(frame.points) && frame.points.length === 2 && frame.points.every(score => Number.isInteger(score) && score >= 0 && score <= 7) &&
    Number.isFinite(frame.x) && frame.x >= -50 && frame.x <= width + 50 && Number.isFinite(frame.y) && frame.y >= 0 && frame.y <= height &&
    Number.isFinite(frame.wait) && (frame.winner === null || frame.winner === 0 || frame.winner === 1)
}

export default function PongGame({ online, onEnd }: MatchProps) {
  const audio = useArcadeAudio()
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [mode, setMode] = useState<'bot' | 'local'>('bot')
  const [status, setStatus] = useState(online ? 'playing' : 'idle')
  const [label, setLabel] = useState('0 – 0')
  const active = useRef(false)
  const sequence = useRef(0)
  const received = useRef(-1)
  const state = useRef(createPong(0))
  const visual = useRef({ x: width / 2, y: height / 2, paddles: [270, 270], score: '' })
  const inputs = useRef(new Set<string>())
  const aim = useRef<[number, number]>([270, 270])
  const pointer = useRef(new Map<number, 0 | 1>())
  const elapsed = useRef(0)
  const netClock = useRef(0)
  const botClock = useRef(0)
  const botTarget = useRef(height / 2)
  const botVelocity = useRef(0)
  const trail = useRef(Array.from({ length: 7 }, () => ({ x: width / 2, y: height / 2 })))
  const lastLabel = useRef('0 – 0')
  const actor = online ? (online.host ? 0 : 1) : 0

  const board = useStage(width, height, (art, delta) => {
    if (online && !online.host && !active.current && received.current < 0) {
      netClock.current += delta
      if (netClock.current >= 250) { netClock.current = 0; online.send({ type: 'pong-ready' }, true) }
    }
    if (active.current) {
      for (const key of inputs.current) {
        const [side, direction] = targetsByKey[key as keyof typeof targetsByKey]
        const seat = online || mode === 'bot' ? actor : side
        aim.current[seat] = direction < 0 ? 0 : height
      }
      if (!online && mode === 'bot') {
        botClock.current += delta
        if (botClock.current >= 135) {
          botClock.current = 0
          botTarget.current = state.current.y + 20
        }
      }
      if (online?.host && online.present?.(online.players[1]) === false) state.current = { ...state.current, winner: 0 }
      if (!online || online.host) {
        elapsed.current += delta
        while (elapsed.current >= 1000 / 60) {
          if (!online && mode === 'bot') {
            const decision = botPaddle(state.current.paddles[1], botTarget.current, botVelocity.current, 1 / 60)
            aim.current[1] = decision.target
            botVelocity.current = decision.speed
          }
          state.current = stepPong(state.current, aim.current, 1 / 60)
          elapsed.current -= 1000 / 60
        }
      }
      netClock.current += delta
      if (online && (netClock.current >= 100 || (online.host && state.current.winner !== null))) {
        netClock.current = 0
        if (online.host) online.send({ type: 'pong-state', seq: ++sequence.current, frame: state.current }, state.current.winner !== null)
        else online.send({ type: 'pong-input', aim: aim.current[1] })
      }
      if (state.current.winner !== null) {
        active.current = false
        onEnd?.()
        setStatus(state.current.winner === 0 ? 'left' : 'right')
      }
    }
    const frame = state.current
    const display = frame.points.join(' – ')
    const shown = visual.current
    const blend = !online || online.host || shown.score !== display ? 1 : Math.min(1, delta / 95)
    shown.score = display
    shown.x += (frame.x - shown.x) * blend
    shown.y += (frame.y - shown.y) * blend
    shown.paddles[0] += (frame.paddles[0] - shown.paddles[0]) * blend
    shown.paddles[1] += (frame.paddles[1] - shown.paddles[1]) * blend
    if (display !== lastLabel.current) { lastLabel.current = display; setLabel(display); audio.tone(500) }
    art.fillStyle(0x172335).fillRoundedRect(12, 12, width - 24, height - 24, 15)
    art.fillStyle(0x526482)
    for (let y = 28; y < height - 20; y += 32) art.fillRect(width / 2 - 2, y, 4, 16)
    art.fillStyle(0x76adff).fillRoundedRect(28, shown.paddles[0] - 51, 13, 102, 5)
    art.fillStyle(0x75f4a9).fillRoundedRect(width - 41, shown.paddles[1] - 51, 13, 102, 5)
    const points = trail.current
    if (reduced || frame.wait > 0 || !active.current) {
      for (const point of points) { point.x = shown.x; point.y = shown.y }
    } else {
      const head = points.pop()!
      head.x = shown.x
      head.y = shown.y
      points.unshift(head)
      for (let index = points.length - 1; index > 0; index--) {
        const point = points[index]
        art.fillStyle(0x75f4a9, (1 - index / points.length) * .23).fillCircle(point.x, point.y, 9 - index)
      }
    }
    art.fillStyle(0xffffff).fillCircle(shown.x, shown.y, 9)
    if (frame.wait > 0 && active.current) {
      art.fillStyle(0x76adff)
      for (let index = 0; index < Math.ceil(frame.wait); index++) art.fillCircle(464 + index * 16, 50, 5)
    }
  })

  useEffect(() => {
    if (!online) return
    return online.subscribe(value => {
      if (!value || typeof value !== 'object' || !('type' in value)) return
      if (online.host && value.type === 'pong-ready' && state.current.winner === null) active.current = true
      if (online.host && value.type === 'pong-input' && 'aim' in value && typeof value.aim === 'number' && Number.isFinite(value.aim)) {
        aim.current[1] = Math.min(height, Math.max(0, value.aim))
      } else if (!online.host && value.type === 'pong-state' && 'frame' in value && isFrame(value.frame) && 'seq' in value && typeof value.seq === 'number' && Number.isSafeInteger(value.seq) && value.seq > received.current) {
        received.current = value.seq
        state.current = value.frame
        active.current = true
      }
    })
  }, [online])

  useEffect(() => {
    function blur() {
      inputs.current.clear()
      aim.current = [...state.current.paddles]
      if (!online && active.current) { active.current = false; setStatus('paused') }
    }
    window.addEventListener('blur', blur)
    return () => window.removeEventListener('blur', blur)
  }, [online])

  function start() {
    if (!audio.muted) audio.activate()
    state.current = createPong(crypto.getRandomValues(new Uint32Array(1))[0])
    inputs.current.clear()
    aim.current = [270, 270]
    elapsed.current = 0
    botClock.current = 0
    botTarget.current = height / 2
    botVelocity.current = 0
    active.current = true
    setStatus('playing')
    board.current?.focus()
  }
  function toggle() {
    if (status !== 'playing' && status !== 'paused') return
    active.current = status === 'paused'
    setStatus(active.current ? 'playing' : 'paused')
    if (active.current) board.current?.focus()
  }
  function point(event: React.PointerEvent<HTMLDivElement>, initial: boolean) {
    const rect = event.currentTarget.getBoundingClientRect()
    if (initial) {
      const seat = !online && mode === 'local' && event.clientX > rect.left + rect.width / 2 ? 1 : actor
      pointer.current.set(event.pointerId, seat)
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    const seat = pointer.current.get(event.pointerId)
    if (seat !== undefined) aim.current[seat] = Math.min(height, Math.max(0, (event.clientY - rect.top) / rect.height * height))
  }

  return <section onKeyDown={event => {
    if (event.key === 'Escape' && !online) toggle()
    if (isInteractiveControl(event.target)) return
    if (event.key in targetsByKey) { event.preventDefault(); inputs.current.add(event.key) }
  }} onKeyUp={event => {
    if (!(event.key in targetsByKey)) return
    inputs.current.delete(event.key)
    const [seat] = targetsByKey[event.key as keyof typeof targetsByKey]
    const player = online || mode === 'bot' ? actor : seat
    aim.current[player] = state.current.paddles[player]
  }}>
    <GameLayout sound mode={online ? 'En línea' : mode === 'bot' ? 'Contra BOT' : 'Dos jugadores'} controls={<><ControlHint keys={['W','S']}>Mover la paleta</ControlHint><ControlHint keys={['↑','↓']}>Mover la paleta derecha en modo local</ControlHint></>} board={
<div ref={board} className="wide-board" aria-label="Cancha de Pong" tabIndex={0}
      onPointerDown={event => point(event, true)} onPointerMove={event => point(event, false)}
      onPointerUp={event => pointer.current.delete(event.pointerId)} onPointerCancel={event => pointer.current.delete(event.pointerId)} />
    } panel={<>
    <div className="filters">
      {!online && <><button aria-pressed={mode === 'bot'} onClick={() => { setMode('bot'); start() }}>Contra BOT</button>
        <button aria-pressed={mode === 'local'} onClick={() => { setMode('local'); start() }}>Dos jugadores</button></>}
      <button aria-pressed={audio.muted} onClick={audio.toggle}>Silencio</button>
      <strong className="match-score" aria-label="Marcador">{label}</strong>
    </div>
    <p role="status">{({ idle: 'Elige un modo para jugar', playing: 'Primero en llegar a 7', paused: 'En pausa', left: 'Ganó la paleta azul', right: 'Ganó la paleta verde' } as Record<string,string>)[status]}</p>
    {!online && <div className="filters"><button onClick={start}>{status === 'idle' ? 'Jugar' : 'Reiniciar'}</button>
      {(status === 'playing' || status === 'paused') && <button onClick={toggle}>{status === 'paused' ? 'Continuar' : 'Pausar'}</button>}</div>}
    <p>Usa W/S o las flechas, o arrastra en la cancha. En local de dos jugadores, cada persona controla su lado.</p>

    </>} />
  </section>
}
