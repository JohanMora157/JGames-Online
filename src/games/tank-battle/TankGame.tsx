import { ControlHint, GameLayout } from '../core/GameLayout'
import { useEffect, useRef, useState } from 'react'
import { useStage } from '../core/useStage'
import { useArcadeAudio } from '../core/useArcadeAudio'
import { botInput, createBattle, height, stepBattle, walls, width, type Input, type Battle } from './rules'

const directions = [['w','↑','Avanzar'],['a','←','Izquierda'],['s','↓','Retroceder'],['d','→','Derecha']] as const
const colors = [0x76adff, 0xff7992] as const
const keyboard = new Set(['w','a','s','d','ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '])

import type { MatchProps } from '../core/match'
import { record, useMatchSync, within } from '../core/useMatchSync'

function parseInput(value: unknown): Input | null {
  const input = record(value)
  return input && within(input.x, -1, 1) && within(input.y, -1, 1) && within(input.angle, -Math.PI, Math.PI) && typeof input.fire === 'boolean'
    ? { x: input.x, y: input.y, angle: input.angle, fire: input.fire } : null
}
function parseBattle(value: unknown): Battle | null {
  const frame = record(value)
  if (!frame || !Array.isArray(frame.tanks) || frame.tanks.length !== 2 || !Array.isArray(frame.bullets) ||
    frame.bullets.length > 16 || !Array.isArray(frame.points) || frame.points.length !== 2 || !frame.points.every(point => within(point, 0, 2)) ||
    (frame.winner !== null && !within(frame.winner, -1, 1))) return null
  function valid(item: unknown) {
    const part = record(item)
    return part && within(part.x, 0, width) && within(part.y, 0, height) && within(part.angle, -Math.PI, Math.PI)
  }
  return frame.tanks.every(tank => valid(tank) && within(tank.hp, 0, 3)) && frame.bullets.every(valid) ? value as Battle : null
}
const idle: Input = { x: 0, y: 0, angle: 0, fire: false }

export default function TankGame({ online, onEnd }: MatchProps) {
  const audio = useArcadeAudio()
  const link = useMatchSync(online, 'tank', parseInput, parseBattle)
  const seat = online && !online.host ? 1 : 0
  const state = useRef(createBattle())
  const visual = useRef(createBattle())
  const pressed = useRef(new Set<string>())
  const aim = useRef(0)
  const elapsed = useRef(0)
  const active = useRef(!!online)
  const [phase, setPhase] = useState(online ? 'playing' : 'idle')
  const [score, setScore] = useState('3 · 3')
  const display = useRef('3 · 3')
  const board = useStage(width, height, (art, delta) => {
    if (active.current) {
      const keys = pressed.current
      const hx = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'))
      const hy = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'))
      if (hx || hy) aim.current = Math.atan2(hy, hx)
      const input: Input = {
        x: Number(keys.has('d')) - Number(keys.has('a')),
        y: Number(keys.has('s')) - Number(keys.has('w')),
        angle: aim.current, fire: keys.has(' '),
      }
      if (online?.host && online.present?.(online.players[1]) === false) state.current = { ...state.current, winner: 0 }
      if (online && !online.host) {
        link.send(delta, input)
        if (link.frames.current) state.current = link.frames.current.data
      } else if (link.ready()) {
        elapsed.current += delta
        while (elapsed.current >= 1000 / 60) {
          const rival = online ? link.inputs.current.get(online.players[1])?.value ?? idle : botInput(state.current)
          const previous = state.current
          state.current = stepBattle(previous, [input, rival], 1 / 60)
          if (previous.tanks[seat].cooldown === 0 && state.current.tanks[seat].cooldown > 0) audio.tone(150, .08)
          elapsed.current -= 1000 / 60
        }
        if (online) link.send(delta, state.current, state.current.winner !== null)
      }
      if (state.current.winner !== null) {
        active.current = false
        setPhase(state.current.winner < 0 ? 'tie' : state.current.winner === seat ? 'win' : 'loss')
        onEnd?.()
      }
    }
    const game = state.current
    const time = game.time < 0 ? 'Salida en ' + Math.ceil(-game.time) : Math.max(0, Math.ceil(90 - game.time)) + ' s'
    const text = game.tanks.map(tank => tank.hp).join(' · ') + ' | Rondas ' + game.points.join(' – ') + ' | ' + time
    if (display.current !== text) { display.current = text; setScore(text) }
    art.lineStyle(1, 0x24344c)
    for (let i = 0; i < width; i += 40) art.lineBetween(i, 0, i, height)
    for (let i = 0; i < height; i += 40) art.lineBetween(0, i, width, i)
    for (const wall of walls) art.fillStyle(0x43516d).fillRoundedRect(wall.x, wall.y, wall.w, wall.h, 6)
    const shown = visual.current
    const blend = !online || online.host || shown.round !== game.round ? 1 : Math.min(1, delta / 95)
    shown.round = game.round
    game.tanks.forEach((target, index) => {
      const tank = shown.tanks[index]
      tank.x += (target.x - tank.x) * blend
      tank.y += (target.y - tank.y) * blend
      tank.angle = target.angle
      art.fillStyle(colors[index]).fillRoundedRect(tank.x - 22, tank.y - 20, 44, 40, 7)
      art.fillStyle(0x202b43).fillCircle(tank.x, tank.y, 13)
      art.lineStyle(10, colors[index]).lineBetween(tank.x, tank.y, tank.x + Math.cos(tank.angle) * 31, tank.y + Math.sin(tank.angle) * 31)
    })
    for (const bullet of game.bullets) art.fillStyle(0xffeaa3).fillCircle(bullet.x, bullet.y, 4)
  })
  useEffect(() => {
    function pause() {
      pressed.current.clear()
      if (!online && active.current) { active.current = false; setPhase('paused') }
    }
    window.addEventListener('blur', pause)
    return () => window.removeEventListener('blur', pause)
  }, [online])
  function start() {
    if (!audio.muted) audio.activate()
    state.current = createBattle()
    elapsed.current = 0
    active.current = true
    pressed.current.clear()
    setPhase('playing')
    board.current?.focus()
  }
  function toggle() {
    pressed.current.clear()
    active.current = !active.current
    setPhase(active.current ? 'playing' : 'paused')
    if (active.current) board.current?.focus()
  }
  function press(event: React.PointerEvent<HTMLButtonElement>) {
    event.currentTarget.setPointerCapture(event.pointerId)
    const key = event.currentTarget.dataset.control
    if (key !== undefined) pressed.current.add(key)
  }
  function release(event: React.PointerEvent<HTMLButtonElement>) {
    const key = event.currentTarget.dataset.control
    if (key !== undefined) pressed.current.delete(key)
  }
  function point(event: React.PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const player = state.current.tanks[seat]
    aim.current = Math.atan2((event.clientY - rect.top) / rect.height * height - player.y, (event.clientX - rect.left) / rect.width * width - player.x)
  }
  return <section onKeyDown={event => {
    if (event.key === 'Escape' && !online && (phase === 'playing' || phase === 'paused')) toggle()
    if (keyboard.has(event.key)) { event.preventDefault(); pressed.current.add(event.key) }
  }} onKeyUp={event => pressed.current.delete(event.key)}>
    <GameLayout mode={online ? 'En línea' : 'Práctica contra BOT'} controls={<><ControlHint keys={['W','A','S','D']}>Mover</ControlHint><ControlHint keys={['↑','←','↓','→','Ratón']}>Apuntar</ControlHint><ControlHint keys={['Espacio','Clic']}>Disparar</ControlHint></>} board={
<div className="wide-board tank-board" ref={board} tabIndex={0} aria-label="Campo de Tank Battle"
      onPointerMove={point} onPointerDown={event => {
        point(event)
        if (event.pointerType === 'mouse') { event.currentTarget.setPointerCapture(event.pointerId); pressed.current.add(' ') }
      }} onPointerUp={() => pressed.current.delete(' ')} onPointerCancel={() => pressed.current.delete(' ')} />
    } panel={<>
<p><strong>{online ? (seat === 0 ? 'Tanque azul' : 'Tanque rosa') : 'Azul vs BOT rosa'} · Vida {score}</strong></p>
    <p role="status">{({ idle: 'Práctica contra BOT', playing: 'Combate en curso', paused: 'En pausa', win: 'Ganaste la partida', tie: 'Empate', loss: online ? 'Ganó el otro jugador' : 'Ganó el BOT' } as Record<string,string>)[phase]}</p>
    {!online && <div className="filters"><button onClick={start}>{phase === 'idle' ? 'Jugar' : 'Reiniciar'}</button>
      {(phase === 'playing' || phase === 'paused') && <button onClick={toggle}>{phase === 'paused' ? 'Continuar' : 'Pausar'}</button>}
    </div>}
    <button aria-pressed={audio.muted} onClick={audio.toggle}>Silencio</button>
    <div className="tank-controls"><div className="snake-pad" aria-label="Mover tanque">
      {directions.map(([key, icon, label], index) => <button key={key} aria-label={label} className={index === 0 ? 'up' : index === 1 ? 'left' : ''} data-control={key} onPointerDown={press} onPointerUp={release} onPointerCancel={release}>{icon}</button>)}
    </div><button data-control=" " onPointerDown={press} onPointerUp={release} onPointerCancel={release}>Disparar</button></div>
    <p>Mueve con WASD, apunta con las flechas o sobre el campo y dispara con espacio. Los controles táctiles permiten moverte y disparar a la vez.</p>

    </>} />
  </section>
}
