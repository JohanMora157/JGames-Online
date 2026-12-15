import { useEffect, useRef, useState } from 'react'
import { ControlHint, GameLayout, isInteractiveControl } from '../core/GameLayout'
import { useStage } from '../core/useStage'
import { useArcadeAudio } from '../core/useArcadeAudio'
import { record, useMatchSync, within } from '../core/useMatchSync'
import type { MatchProps } from '../core/match'
import { RecordForm } from '../../features/leaderboard/RecordForm'
import { useRanking } from '../../features/leaderboard/useRanking'
import { createSpace, neutralSpace, parseSpaceInput, spaceHeight, spaceHz, spaceWidth, tickSpace, type SpaceInput, type SpaceRun } from '../../../supabase/functions/_shared/space'

const keys = new Set(['w', 'a', 's', 'd', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', ' ', 'f'])
const shipColors = [0x75f4a9, 0x76adff]
const enemyColors = [0xff826d, 0xf6c267, 0xcc93ff, 0xff517b]
const backend = import.meta.env.VITE_SPACE_BACKEND === 'true'
const label = { idle: 'Listo para despegar', playing: 'Misión en curso', paused: 'En pausa', end: 'Misión terminada' }

function parseSpaceFrame(value: unknown): SpaceRun | null {
  const frame = record(value)
  if (!frame || !Array.isArray(frame.ships) || frame.ships.length !== 2 ||
    !Array.isArray(frame.enemies) || frame.enemies.length > 12 ||
    !Array.isArray(frame.shots) || frame.shots.length > 60 ||
    !Array.isArray(frame.pickups) || frame.pickups.length > 4 ||
    !within(frame.tick, 0, 30_000) || !within(frame.wave, 0, 500) ||
    !within(frame.score, 0, 1_000_000) || !within(frame.streak, 0, 10000) ||
    !within(frame.best, 0, 10000) || typeof frame.done !== 'boolean') return null
  const spatial = (value: unknown) => {
    const point = record(value)
    return !!point && within(point.x, -25, 745) && within(point.y, -250, 580)
  }
  if (!frame.ships.every(ship => spatial(ship) && within(ship.hp, 0, 3) && within(ship.missiles, 0, 4)) ||
      !frame.enemies.every(item => spatial(item) && Number.isInteger(item.kind) && within(item.kind, 0, 3)) ||
      !frame.shots.every(spatial) || !frame.pickups.every(spatial)) return null
  return value as SpaceRun
}

export default function SpaceGame({ online, onEnd }: MatchProps) {
  const sync = useMatchSync(online, 'space-war', parseSpaceInput, parseSpaceFrame)
  const ranking = useRanking('space-war:solo:v1')
  const audio = useArcadeAudio()
  const pressed = useRef(new Set<string>())
  const pointerTarget = useRef<{ x: number; y: number } | null>(null)
  const phase = useRef<keyof typeof label>(online ? 'playing' : 'idle')
  const [view, setView] = useState<keyof typeof label>(online ? 'playing' : 'idle')
  const [hud, setHud] = useState({ wave: 0, score: 0, life: 3, partner: 3, streak: 0, best: 0, missiles: 0 })
  const lastHud = useRef('')
  const lastInput = useRef(neutralSpace)
  const lastShot = useRef(0)
  const lastLife = useRef(3)
  const elapsed = useRef(0)
  const current = useRef<SpaceRun | null>(null)
  const seat = online && !online.host ? 1 : 0

  function setPhase(next: keyof typeof label) {
    phase.current = next
    setView(next)
  }

  const board = useStage(spaceWidth, spaceHeight, (art, delta) => {
    const state = current.current ??= createSpace(921, online ? 2 : 1)
    if (phase.current === 'playing') {
      const ship = state.ships[seat]
      const key = pressed.current
      const target = pointerTarget.current
      const controls: SpaceInput = {
        x: target ? (Math.abs(target.x - ship.x) < 7 ? 0 : Math.sign(target.x - ship.x))
          : Number(key.has('d') || key.has('ArrowRight')) - Number(key.has('a') || key.has('ArrowLeft')),
        y: target ? (Math.abs(target.y - ship.y) < 7 ? 0 : Math.sign(target.y - ship.y))
          : Number(key.has('s') || key.has('ArrowDown')) - Number(key.has('w') || key.has('ArrowUp')),
        fire: key.has(' '), missile: key.has('f'),
      }
      if (online && !online.host) {
        sync.send(delta, controls)
        if (sync.frames.current) current.current = sync.frames.current.data
      } else if (sync.ready()) {
        if (online && online.present?.(online.players[1]) === false) state.ships[1].hp = 0
        elapsed.current += delta
        while (elapsed.current >= 1000 / spaceHz && !state.done) {
          elapsed.current -= 1000 / spaceHz
          const previous = lastInput.current
          if (!online && backend && (previous.x !== controls.x || previous.y !== controls.y ||
            previous.fire !== controls.fire || previous.missile !== controls.missile)) {
            ranking.log({ ...controls, tick: state.tick + 1 })
          }
          lastInput.current = controls
          tickSpace(state, online ? [controls, sync.inputs.current.get(online.players[1])?.value ?? neutralSpace] : [controls])
        }
        if (online) sync.send(delta, state, state.done)
      }
    }
    const frame = current.current
    const own = frame.ships[seat]
    if (own.shot > lastShot.current) audio.tone(420, .045)
    if (own.hp < lastLife.current) audio.tone(110, .13)
    lastShot.current = own.shot
    lastLife.current = own.hp
    const values = { wave: frame.wave, score: frame.score, life: own.hp, partner: frame.ships[1 - seat]?.hp ?? 0,
      streak: frame.streak, best: frame.best, missiles: own.missiles }
    const key = Object.values(values).join('|')
    if (key !== lastHud.current) { lastHud.current = key; setHud(values) }
    if (frame.done && phase.current === 'playing') {
      setPhase('end')
      if (!online && backend) void ranking.finish(frame.score, frame.tick)
      onEnd?.()
    }
    art.fillStyle(0x101628).fillRect(0, 0, spaceWidth, spaceHeight)
    art.fillStyle(0x374166, .5).fillCircle(591, 148, 108)
    art.lineStyle(3, 0x6977ae, .38).strokeCircle(591, 148, 119)
    art.fillStyle(0x6c7598, .65)
    for (let star = 1; star <= 48; star++) {
      const speed = 1 + star % 3
      art.fillCircle(star * 113 % spaceWidth, (star * 197 + frame.tick * speed) % spaceHeight, speed / 2)
    }
    for (const enemy of frame.enemies) {
      const size = enemy.kind === 3 ? 49 : 19
      art.fillStyle(enemyColors[enemy.kind]).fillTriangle(enemy.x - size, enemy.y - 14, enemy.x + size, enemy.y - 14, enemy.x, enemy.y + 18)
      art.fillStyle(0x291f39).fillRoundedRect(enemy.x - size / 2, enemy.y - 8, size, 12, 5)
      art.fillStyle(0xffe0b2).fillCircle(enemy.x, enemy.y + 1, enemy.kind === 3 ? 7 : 3)
    }
    for (const shot of frame.shots) {
      art.fillStyle(shot.enemy ? 0xff725d : shot.damage > 1 ? 0xffdf82 : 0x90f6cc)
        .fillRoundedRect(shot.x - 2, shot.y - 7, shot.damage > 1 ? 7 : 4, 14, 2)
    }
    for (const pickup of frame.pickups) {
      art.fillStyle(0xffd17e, .2).fillCircle(pickup.x, pickup.y, 17)
      art.fillStyle(0xffd17e).fillRoundedRect(pickup.x - 7, pickup.y - 7, 14, 14, 3)
      art.fillStyle(0x382f54).fillCircle(pickup.x, pickup.y, 3)
    }
    frame.ships.forEach((ship, index) => {
      if (ship.hp === 0 || (ship.safe > 0 && frame.tick % 8 > 4)) return
      const color = shipColors[index]
      art.fillStyle(color).fillTriangle(ship.x - 18, ship.y + 12, ship.x + 18, ship.y + 12, ship.x, ship.y - 22)
      art.fillStyle(0x263b54).fillRoundedRect(ship.x - 6, ship.y - 6, 12, 17, 5)
      art.fillStyle(0xffc984, .8).fillTriangle(ship.x - 7, ship.y + 12, ship.x + 7, ship.y + 12, ship.x, ship.y + 19 + frame.tick % 6)
      if (ship.shield > 0) art.lineStyle(2, color, .8).strokeCircle(ship.x, ship.y, 27)
    })
  })

  useEffect(() => {
    function blur() {
      pressed.current.clear()
      pointerTarget.current = null
      if (!online && phase.current === 'playing') setPhase('paused')
    }
    window.addEventListener('blur', blur)
    return () => window.removeEventListener('blur', blur)
  }, [online])

  async function start() {
    audio.activate()
    setPhase('idle')
    const seed = backend ? await ranking.start() : crypto.getRandomValues(new Uint32Array(1))[0]
    if (seed === undefined) return
    current.current = createSpace(seed)
    elapsed.current = 0
    lastInput.current = neutralSpace
    pressed.current.clear()
    pointerTarget.current = null
    setPhase('playing')
    board.current?.focus()
  }

  function toggle() {
    if (online || (phase.current !== 'playing' && phase.current !== 'paused')) return
    setPhase(phase.current === 'playing' ? 'paused' : 'playing')
    pressed.current.clear()
    pointerTarget.current = null
    if (phase.current === 'playing') board.current?.focus()
  }

  function point(event: React.PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    pointerTarget.current = { x: (event.clientX - rect.left) * spaceWidth / rect.width, y: (event.clientY - rect.top) * spaceHeight / rect.height }
  }

  function hold(event: React.PointerEvent<HTMLButtonElement>, key: string) {
    pressed.current.add(key)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  return <section onKeyDown={event => {
    if (event.key === 'Escape') toggle()
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key
    if (keys.has(key) && !isInteractiveControl(event.target)) {
      event.preventDefault()
      pressed.current.add(key)
    }
  }} onKeyUp={event => pressed.current.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key)}>
    <GameLayout touch={<div className="filters space-actions">
          <button onPointerDown={event => hold(event, ' ')} onLostPointerCapture={() => pressed.current.delete(' ')}>Disparar</button>
          <button disabled={!hud.missiles} onPointerDown={event => hold(event, 'f')} onLostPointerCapture={() => pressed.current.delete('f')}>Misil</button>
        </div>}
      sound mode={online ? 'Cooperativo' : 'Supervivencia individual'} ranked={backend && !online}
      controls={<><ControlHint keys={['W','A','S','D','↑','←','↓','→']}>Mover la nave</ControlHint><ControlHint keys={['Espacio']}>Disparar</ControlHint><ControlHint keys={['F']}>Lanzar misil</ControlHint></>}
      board={<div ref={board} className="wide-board space-board" tabIndex={0} aria-label="Sector de Space War"
        onPointerDown={event => {
          event.currentTarget.setPointerCapture(event.pointerId)
          audio.activate()
          point(event)
          if (event.pointerType === 'mouse') pressed.current.add(' ')
        }}
        onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) point(event) }}
        onLostPointerCapture={() => { pointerTarget.current = null; pressed.current.delete(' ') }} />}
      panel={<>
        <p role="status">{label[view]}</p>
        <strong>Oleada {hud.wave || '—'} · {hud.score.toLocaleString('es')} pts</strong>
        <p>Vida {hud.life} / 3{online && ' · Compañero ' + hud.partner + ' / 3'}</p>
        <p>Racha {hud.streak} · Mejor {hud.best} · Misiles {hud.missiles}</p>
        <div className="filters">
          {!online && <button onClick={() => void start()} disabled={ranking.starting}>{view === 'idle' ? 'Jugar' : 'Reiniciar'}</button>}
          {!online && (view === 'playing' || view === 'paused') && <button onClick={toggle}>{view === 'playing' ? 'Pausar' : 'Continuar'}</button>}
          <button aria-pressed={audio.muted} onClick={audio.toggle}>Silencio</button>
        </div>
        <p>Arrastra la nave en el sector y mantén Disparar con otro dedo.</p>
        {backend && !online && <RecordForm ranking={ranking} />}
      </>} />
  </section>
}
