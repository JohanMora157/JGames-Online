import { ControlHint, GameLayout, isInteractiveControl } from '../core/GameLayout'
import { useEffect, useRef, useState } from 'react'
import { useStage } from '../core/useStage'
import { useArcadeAudio } from '../core/useArcadeAudio'
import { useRanking } from '../../features/leaderboard/useRanking'
import { RecordForm } from '../../features/leaderboard/RecordForm'
import { botInput, createBattle, height, stepBattle, maxAmmo, reloadSeconds, tankScore, width, type Input, type Battle } from './rules'
import { isMapId, mapIds, maps, type MapId } from './maps'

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
  if (!frame || !isMapId(frame.map) || !Array.isArray(frame.tanks) || frame.tanks.length !== 2 || !Array.isArray(frame.bullets) ||
    frame.bullets.length > 16 || !Array.isArray(frame.points) || frame.points.length !== 2 || !frame.points.every(point => within(point, 0, 2)) ||
    (frame.winner !== null && !within(frame.winner, -1, 1))) return null
  function valid(item: unknown) {
    const part = record(item)
    return part && within(part.x, 0, width) && within(part.y, 0, height) && within(part.angle, -Math.PI, Math.PI)
  }
  return frame.tanks.every(tank => valid(tank) && within(tank.hp, 0, 3) && within(tank.ammo, 0, maxAmmo) && within(tank.reload, 0, reloadSeconds)) && frame.bullets.every(valid) ? value as Battle : null
}
const rankEnabled = import.meta.env.VITE_TANK_RANKED === 'true'
const idle: Input = { x: 0, y: 0, angle: 0, fire: false }

export default function TankGame({ online, onEnd }: MatchProps) {
  const audio = useArcadeAudio()
  const ranking = useRanking('tank-battle:survival:v1')
  const [ranked, setRanked] = useState(false)
  const lastInput = useRef({ x: 0, y: 0, milli: 0, fire: false })
  const link = useMatchSync(online, 'tank', parseInput, parseBattle)
  const seat = online && !online.host ? 1 : 0
  const [map, setMap] = useState<MapId | 'random'>('base')
  const [survival, setSurvival] = useState(false)
  const [paint, setPaint] = useState(0x76adff)
  const [hud, setHud] = useState({ ammo: maxAmmo, reload: 0, map: 'base' as MapId, streak: 0, best: 0, defeated: 0, power: '' })
  const hudVersion = useRef('')
  const hullAngles = useRef([0, Math.PI])
  const hitEffects = useRef([0, 0])
  const triedFire = useRef(false)
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [initial] = useState(() => createBattle(
    online?.host ? (isMapId(online.preset) ? online.preset : mapIds[crypto.getRandomValues(new Uint32Array(1))[0] % mapIds.length]) : 'base',
  ))
  const state = useRef(initial)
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
      if (input.fire && !triedFire.current && state.current.tanks[seat].ammo === 0) audio.tone(85, .07)
      triedFire.current = input.fire
      if (online?.host && online.present?.(online.players[1]) === false) state.current = { ...state.current, winner: 0 }
      if (online && !online.host) {
        link.send(delta, input)
        if (link.frames.current) state.current = link.frames.current.data
      } else if (link.ready()) {
        elapsed.current += delta
        while (elapsed.current >= 1000 / 60) {
          const rival = online ? link.inputs.current.get(online.players[1])?.value ?? idle : botInput(state.current)
          const previous = state.current
          const milli = Math.max(-3141, Math.min(3141, Math.round(input.angle * 1000)))
          let local = input
          if (!online && ranked) {
            const change = { x: input.x, y: input.y, milli, fire: input.fire }
            const old = lastInput.current
            if (old.x !== change.x || old.y !== change.y || old.milli !== change.milli || old.fire !== change.fire) {
              ranking.log({ ...change, tick: previous.ticks + 1 })
              lastInput.current = change
            }
            local = { ...input, angle: milli / 1000 }
          }
          state.current = stepBattle(previous, [local, rival], 1 / 60)
          if (state.current.tanks[seat].ammo < previous.tanks[seat].ammo) audio.tone(150, .08)
          elapsed.current -= 1000 / 60
        }
        if (online) link.send(delta, state.current, state.current.winner !== null)
      }
      if (state.current.winner !== null) {
        active.current = false
        setPhase(state.current.winner < 0 ? 'tie' : state.current.winner === seat ? 'win' : 'loss')
        if (!online && ranked) void ranking.finish(tankScore(state.current), state.current.ticks)
        onEnd?.()
      }
    }
    const game = state.current
    const own = game.tanks[seat]
    const currentHud = { ammo: own.ammo, reload: own.ammo < maxAmmo ? Math.ceil((reloadSeconds - own.reload) * 10) / 10 : 0,
      map: game.map, streak: game.streak, best: game.best, defeated: game.defeated,
      power: own.rocket ? 'Cohete cargado' : own.shield > 0 ? 'Escudo' : own.haste > 0 ? 'Velocidad' : '' }
    const hudKey = Object.values(currentHud).join('|')
    if (hudVersion.current !== hudKey) { hudVersion.current = hudKey; setHud(currentHud) }
    const time = game.time < 0 ? 'Salida en ' + Math.ceil(-game.time) : Math.max(0, Math.ceil(90 - game.time)) + ' s'
    const text = game.survival ? 'Oleada ' + game.round + ' · Vida ' + own.hp : 'Vida ' + game.tanks.map(tank => tank.hp).join(' · ') + ' | Rondas ' + game.points.join(' – ') + ' | ' + time
    if (display.current !== text) { display.current = text; setScore(text) }
    const terrain = maps[game.map]
    art.fillStyle(terrain.ground).fillRect(0, 0, width, height)
    art.fillStyle(terrain.path).fillRoundedRect(32, height / 2 - 48, width - 64, 96, 40)
    for (let index = 0; index < 32; index++) {
      const x = (193 * index + 37) % width
      const y = (197 * index + 13) % height
      art.fillStyle(terrain.cover, .18).fillCircle(x, y, 5 + (index % 4) * 2)
    }
    for (const wall of terrain.walls) {
      art.fillStyle(0x101820, .5).fillRoundedRect(wall.x + 6, wall.y + 7, wall.w, wall.h, 8)
      art.fillStyle(terrain.cover).fillRoundedRect(wall.x, wall.y, wall.w, wall.h, wall.type === 'rock' ? 15 : 5)
      art.lineStyle(2, 0xf0f7ff, .24).lineBetween(wall.x + 8, wall.y + 6, wall.x + wall.w - 8, wall.y + 6)
    }
    if (game.power) {
      const item = game.power
      const colors = { rocket: 0xff795a, shield: 0x76adff, repair: 0x75f4a9, haste: 0xbda1ff, ammo: 0xffcd78 }
      art.fillStyle(colors[item.kind], .18).fillCircle(item.x, item.y, 21)
      art.lineStyle(2, colors[item.kind]).strokeCircle(item.x, item.y, 15)
      art.fillStyle(colors[item.kind]).fillRoundedRect(item.x - 6, item.y - 6, 12, 12, 3)
    }
    const shown = visual.current
    const blend = !online || online.host || shown.round !== game.round ? 1 : Math.min(1, delta / 95)
    shown.round = game.round
    game.tanks.forEach((target, index) => {
      const tank = shown.tanks[index]
      const dx = target.x - tank.x
      const dy = target.y - tank.y
      if (Math.hypot(dx, dy) > .4 && shown.round === game.round) hullAngles.current[index] = Math.atan2(dy, dx)
      tank.x += dx * blend
      tank.y += (target.y - tank.y) * blend
      tank.angle = target.angle
      if (target.hp < tank.hp) hitEffects.current[index] = 260
      tank.hp = target.hp
      const flash = hitEffects.current[index]
      if (!reduced && flash > 0) {
        art.lineStyle(3, 0xffa467, flash / 260).strokeCircle(tank.x, tank.y, 22 + (1 - flash / 260) * 24)
        hitEffects.current[index] = Math.max(0, flash - delta)
      }
      const heading = hullAngles.current[index]
      const cos = Math.cos(heading)
      const sin = Math.sin(heading)
      for (const side of [-13, 13]) {
        art.lineStyle(12, 0x101820).lineBetween(
          tank.x - cos * 19 - sin * side, tank.y - sin * 19 + cos * side,
          tank.x + cos * 19 - sin * side, tank.y + sin * 19 + cos * side)
      }
      const color = !online && index === 0 ? paint : colors[index]
      art.lineStyle(22, color).lineBetween(tank.x - cos * 16, tank.y - sin * 16, tank.x + cos * 16, tank.y + sin * 16)
      if (target.shield > 0) art.lineStyle(2, 0xccecff, .8).strokeCircle(tank.x, tank.y, 28)
      art.fillStyle(0x202b43).fillCircle(tank.x, tank.y, 13)
      const barrel = 31 - target.cooldown / .45 * 5
      art.lineStyle(10, color).lineBetween(tank.x, tank.y, tank.x + Math.cos(tank.angle) * barrel, tank.y + Math.sin(tank.angle) * barrel)
    })
    for (const bullet of game.bullets) {
      const size = bullet.rocket ? 16 : 9
      art.lineStyle(bullet.rocket ? 6 : 4, bullet.rocket ? 0xff8e65 : 0xffeaa3)
        .lineBetween(bullet.x - Math.cos(bullet.angle) * size, bullet.y - Math.sin(bullet.angle) * size, bullet.x, bullet.y)
      art.fillStyle(0xf9f5da).fillCircle(bullet.x, bullet.y, bullet.rocket ? 3.5 : 2)
    }
  })
  useEffect(() => {
    function pause() {
      pressed.current.clear()
      if (!online && active.current) { active.current = false; setPhase('paused') }
    }
    window.addEventListener('blur', pause)
    return () => window.removeEventListener('blur', pause)
  }, [online])
  async function start() {
    if (!audio.muted) audio.activate()
    const chosen = map === 'random' ? mapIds[crypto.getRandomValues(new Uint32Array(1))[0] % mapIds.length] : map
    if (ranked) {
      active.current = false
      if (await ranking.start() === undefined) return
    }
    state.current = createBattle(ranked ? 'base' : chosen, survival)
    lastInput.current = { x: 0, y: 0, milli: 0, fire: false }
    hullAngles.current = [0, Math.PI]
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
    if (isInteractiveControl(event.target)) return
    if (keyboard.has(event.key)) { event.preventDefault(); pressed.current.add(event.key) }
  }} onKeyUp={event => pressed.current.delete(event.key)}>
    <GameLayout touch={<div className="tank-controls"><div className="snake-pad" aria-label="Mover tanque">
      {directions.map(([key, icon, label], index) => <button key={key} aria-label={label} className={index === 0 ? 'up' : index === 1 ? 'left' : ''} data-control={key} onPointerDown={press} onPointerUp={release} onPointerCancel={release}>{icon}</button>)}
    </div><button data-control=" " onPointerDown={press} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>Disparar</button></div>}
      sound ranked={!online && ranked} mode={online ? 'En línea' : survival ? 'Supervivencia' : 'Práctica contra BOT'} controls={<><ControlHint keys={['W','A','S','D']}>Mover</ControlHint><ControlHint keys={['↑','←','↓','→','Ratón']}>Apuntar</ControlHint><ControlHint keys={['Espacio','Clic']}>Disparar</ControlHint></>} board={
<div className="wide-board tank-board" ref={board} tabIndex={0} aria-label="Campo de Tank Battle"
      onPointerMove={point} onPointerDown={event => {
        point(event)
        if (event.pointerType === 'mouse') { event.currentTarget.setPointerCapture(event.pointerId); pressed.current.add(' ') }
      }} onPointerUp={() => pressed.current.delete(' ')} onPointerCancel={() => pressed.current.delete(' ')} />
    } panel={<>
<p><strong>{online ? (seat === 0 ? 'Tanque azul' : 'Tanque rosa') : 'Azul vs BOT rosa'} · {score}</strong></p>
    <p>{maps[hud.map].title}{hud.power && ' · ' + hud.power}</p>
    <div className="ammo-meter" aria-label={'Munición ' + hud.ammo + ' de ' + maxAmmo}>
      {Array.from({ length: maxAmmo }, (_, index) => <span key={index} data-loaded={index < hud.ammo} />)}
      <span className="ammo-text">{hud.reload ? (hud.ammo === 0 ? 'Sin munición · ' : 'Recarga ') + hud.reload.toFixed(1) + ' s' : 'Munición lista'}</span>
    </div>
    {!online && (phase === 'idle' || phase === 'loss' || phase === 'win' || phase === 'tie') && <div className="road-settings">
      <label>Mapa <select disabled={ranked} value={ranked ? 'base' : map} onChange={event => setMap(event.target.value as MapId | 'random')}>
        {mapIds.map(id => <option key={id} value={id}>{maps[id].title}</option>)}
        <option value="random">Aleatorio</option>
      </select></label>
      <label>Pintura <select value={paint} onChange={event => setPaint(Number(event.target.value))}>
        <option value={0x76adff}>Azul</option><option value={0x75f4a9}>Verde</option><option value={0xffb66c}>Ámbar</option>
      </select></label>
      <label>Modalidad <select value={ranked ? 'ranked' : survival ? 'survival' : 'duel'} onChange={event => { setRanked(event.target.value === 'ranked'); setSurvival(event.target.value !== 'duel') }}>
        <option value="duel">Duelo contra BOT</option><option value="survival">Supervivencia</option>{rankEnabled && <option value="ranked">Supervivencia · clasificatoria</option>}
      </select></label>
    </div>}
    {!online && ranked && <RecordForm ranking={ranking} />}
    {!online && survival && <p>Derrotados {hud.defeated} · Racha {hud.streak} · Mejor {hud.best} · {hud.defeated * 100 + hud.best * 25} pts</p>}
    <p role="status">{({ idle: 'Práctica contra BOT', playing: 'Combate en curso', paused: 'En pausa', win: 'Ganaste la partida', tie: 'Empate', loss: online ? 'Ganó el otro jugador' : 'Ganó el BOT' } as Record<string,string>)[phase]}</p>
    {!online && <div className="filters"><button onClick={() => void start()} disabled={ranking.starting}>{phase === 'idle' ? 'Jugar' : 'Reiniciar'}</button>
      {(phase === 'playing' || phase === 'paused') && <button onClick={toggle}>{phase === 'paused' ? 'Continuar' : 'Pausar'}</button>}
    </div>}
    <button aria-pressed={audio.muted} onClick={audio.toggle}>Silencio</button>
    <p>Mueve con WASD, apunta con las flechas o sobre el campo y dispara con espacio. Los controles táctiles permiten moverte y disparar a la vez.</p>

    </>} />
  </section>
}
