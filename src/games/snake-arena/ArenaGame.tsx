import { ControlHint, GameLayout, isInteractiveControl } from '../core/GameLayout'
import { useEffect, useRef, useState } from 'react'
import { useStage } from '../core/useStage'
import { useArcadeAudio } from '../core/useArcadeAudio'
import { createArena, radius, respawnPlayer, tickArena, type ArenaInput } from './rules'

import type { MatchProps } from '../core/match'
import { useMatchSync } from '../core/useMatchSync'
import { packArena, parseArena, parseArenaInput, unpackArena } from './protocol'

const directions: Record<string, number> = { w: -Math.PI / 2, a: Math.PI, s: Math.PI / 2, d: 0, ArrowUp: -Math.PI / 2, ArrowLeft: Math.PI, ArrowDown: Math.PI / 2, ArrowRight: 0 }
type Phase = 'idle' | 'playing' | 'paused' | 'dead' | 'finished'

export default function ArenaGame({ online, onEnd }: MatchProps) {
  const audio = useArcadeAudio()
  const link = useMatchSync(online, 'arena', parseArenaInput, parseArena)
  const seat = online ? online.players.indexOf(online.me) : 0
  const [initial] = useState(() => createArena(23, online?.players.length ?? 1, online ? 0 : 4))
  const game = useRef(initial)
  const phase = useRef<Phase>(online ? 'playing' : 'idle')
  const respawn = useRef(false)
  const received = useRef(-1)
  const lastMass = useRef(30)
  const camera = useRef<{ x: number; y: number } | null>(null)
  const [skin, setSkin] = useState(0xbda1ff)
  const [pattern, setPattern] = useState(() => localStorage.getItem('arena-pattern') ?? 'solid')
  const angle = useRef<number | null>(null)
  const boost = useRef(false)
  const elapsed = useRef(0)
  const hudTime = useRef(0)
  const [status, setStatus] = useState<Phase>(online ? 'playing' : 'idle')
  const [hud, setHud] = useState({ mass: 30, time: 480, respawn: false, leaders: [] as { alias: string; mass: number }[] })
  function setPhase(next: Phase) { phase.current = next; setStatus(next) }

  const board = useStage(900, 600, (art, delta) => {
    if (phase.current === 'playing' || phase.current === 'dead') {
      const input: ArenaInput = { angle: angle.current, boost: boost.current, respawn: respawn.current }
      if (online && !online.host) {
        link.send(delta, input)
        const frame = link.frames.current
        if (frame && frame.seq > received.current && frame.data.w.length === online.players.length) {
          received.current = frame.seq
          game.current = unpackArena(frame.data)
        }
      } else if (link.ready()) {
        const state = game.current
        const actions = online ? online.players.map((peer, index) => index === seat ? input : link.inputs.current.get(peer)?.value ?? { angle: null, boost: false, respawn: false }) : [input]
        elapsed.current += delta
        while (elapsed.current >= 1000 / 30 && state.time < 480) {
          actions.forEach((action, index) => {
            if (online?.present?.(online.players[index]) === false) {
              state.worms[index].alive = false
              state.worms[index].respawn = 481
            } else if (action.respawn) respawnPlayer(state, index)
          })
          tickArena(state, actions, 1 / 30)
          elapsed.current -= 1000 / 30
        }
        if (online) link.send(delta, () => packArena(state), state.time >= 480)
      }
      if (game.current.worms[seat].alive && phase.current === 'dead') {
        respawn.current = false
        setPhase('playing')
      }
      if (!game.current.worms[seat].alive && phase.current === 'playing') setPhase('dead')
      if (game.current.time >= 480) { setPhase('finished'); onEnd?.() }
    }
    const state = game.current
    const player = state.worms[seat]
    const currentMass = Math.floor(player.mass)
    if (currentMass > lastMass.current) audio.tone(570, .07)
    lastMass.current = currentMass
    hudTime.current += delta
    if (hudTime.current >= 160) {
      hudTime.current = 0
      setHud({
        mass: Math.floor(player.mass), time: Math.max(0, Math.ceil(480 - state.time)),
        respawn: !player.alive && player.respawn <= state.time,
        leaders: state.worms.filter(worm => worm.alive).sort((a, b) => b.mass - a.mass).slice(0, 5)
          .map(worm => ({ alias: worm.alias, mass: Math.floor(worm.mass) })),
      })
    }
    const scale = Math.max(.73, 1 - (player.mass - 30) / 900)
    const focus = camera.current ?? { x: player.x, y: player.y }
    focus.x += (player.x - focus.x) * Math.min(1, delta / 85)
    focus.y += (player.y - focus.y) * Math.min(1, delta / 85)
    camera.current = focus
    const x = (world: number) => 450 + (world - focus.x) * scale
    const y = (world: number) => 300 + (world - focus.y) * scale
    art.fillStyle(0x1c2740).fillCircle(x(0), y(0), radius * scale)
    art.lineStyle(1, 0x2a3b57)
    for (let i = Math.floor((player.x - 650) / 70) * 70; i < player.x + 650; i += 70) art.lineBetween(x(i), 0, x(i), 600)
    for (let i = Math.floor((player.y - 500) / 70) * 70; i < player.y + 500; i += 70) art.lineBetween(0, y(i), 900, y(i))
    art.lineStyle(4, 0xff7992).strokeCircle(x(0), y(0), radius * scale)
    state.pellets.forEach((pellet, index) => {
      const px = x(pellet.x)
      const py = y(pellet.y)
      if (px < -8 || py < -8 || px > 908 || py > 608) return
      art.fillStyle([0x75f4a9, 0xffb66c, 0xbda1ff][index % 3]).fillCircle(px, py, 4)
    })
    for (const worm of state.worms) {
      if (!worm.alive) continue
      art.lineStyle(20 * scale, worm.color).fillStyle(worm.color)
      let previous: { x: number; y: number } = worm
      for (const [index, segment] of worm.path.entries()) {
        const px = x(segment.x)
        const py = y(segment.y)
        if (px < -45 || py < -45 || px > 945 || py > 645) { previous = segment; continue }
        if (worm.boosting && index % 2 === 0) {
          art.fillStyle(worm.color, .18).fillCircle(px, py, 17 * scale)
          art.fillStyle(worm.color)
        }
        art.lineBetween(x(previous.x), y(previous.y), x(segment.x), y(segment.y))
        art.fillCircle(x(segment.x), y(segment.y), 10 * scale)
        if (!online && worm.id === seat && pattern !== 'solid') {
          const band = pattern === 'arcade' ? index % 4 < 2 : true
          if (band) {
            art.fillStyle(pattern === 'neon' ? 0xd9ffcf : 0x273044, pattern === 'neon' ? .7 - (index % 8) * .07 : .8)
              .fillCircle(px, py, (pattern === 'arcade' ? 6 : 5) * scale)
            art.fillStyle(worm.color)
          }
        }
        previous = segment
      }
      if (worm.boosting) art.fillStyle(worm.color, .25).fillCircle(x(worm.x), y(worm.y), 22 * scale)
      art.fillStyle(worm.color).fillCircle(x(worm.x), y(worm.y), 13 * scale)
      const dx = Math.cos(worm.angle)
      const dy = Math.sin(worm.angle)
      for (const side of [-1, 1]) {
        const eyeX = worm.x + dx * 5 - dy * 5 * side
        const eyeY = worm.y + dy * 5 + dx * 5 * side
        art.fillStyle(0xf4f9fd).fillCircle(x(eyeX), y(eyeY), 3.6 * scale)
        art.fillStyle(0x151925).fillCircle(x(eyeX + dx), y(eyeY + dy), 1.9 * scale)
      }
    }
    art.fillStyle(0x10131b, .85).fillCircle(842, 539, 45)
    art.lineStyle(1, 0x76adff).strokeCircle(842, 539, 45)
    for (const worm of state.worms) {
      if (worm.alive) art.fillStyle(worm.color).fillCircle(842 + worm.x / radius * 42, 539 + worm.y / radius * 42, 3)
    }
  })
  useEffect(() => {
    function blur() {
      boost.current = false
      if (!online && phase.current === 'playing') setPhase('paused')
    }
    window.addEventListener('blur', blur)
    return () => window.removeEventListener('blur', blur)
  }, [online])
  function reset() {
    if (!audio.muted) audio.activate()
    game.current = createArena(crypto.getRandomValues(new Uint32Array(1))[0])
    game.current.worms[0].color = skin
    camera.current = null
    elapsed.current = 0
    angle.current = null
    boost.current = false
    setPhase('playing')
    board.current?.focus()
  }
  function toggle() {
    setPhase(phase.current === 'playing' ? 'paused' : 'playing')
    if (phase.current === 'playing') board.current?.focus()
  }
  function aim(event: React.PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left - rect.width / 2
    const y = event.clientY - rect.top - rect.height / 2
    if (Math.hypot(x, y) > 8) angle.current = Math.atan2(y, x)
  }
  const winner = hud.leaders[0]
  const finished = !winner ? 'Ronda sin supervivientes' : hud.leaders[1]?.mass === winner.mass ? 'Empate en la arena' : 'Ganó ' + winner.alias
  return <section onKeyDown={event => {
    if (event.key === 'Escape' && !online && (status === 'playing' || status === 'paused')) toggle()
    if (isInteractiveControl(event.target)) return
    if (event.key in directions) { event.preventDefault(); angle.current = directions[event.key] }
    if (event.key === ' ') { event.preventDefault(); boost.current = true }
  }} onKeyUp={event => { if (event.key === ' ') boost.current = false }}>
    <GameLayout touch={<button className="boost" disabled={status !== 'playing'} onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); boost.current = true }}
        onPointerUp={() => { boost.current = false }} onPointerCancel={() => { boost.current = false }}>Impulso</button>}
      sound mode={online ? 'En línea' : 'Práctica con bots'} controls={<><ControlHint keys={['W','A','S','D','Ratón']}>Cambiar dirección</ControlHint><ControlHint keys={['Espacio']}>Impulso</ControlHint></>} board={
    <div className="wide-board tank-board" ref={board} tabIndex={0} aria-label="Campo de Snake Arena" onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); aim(event) }} onPointerMove={aim} />
    } panel={<>
    <p><strong>Masa {hud.mass} · {Math.floor(hud.time / 60)}:{String(hud.time % 60).padStart(2, '0')}</strong></p>
    <p role="status">{({ idle: 'Práctica con 4 BOT', playing: 'En la arena', paused: 'En pausa', dead: 'Fuera de la arena', finished })[status]}</p>
    <div className="filters">
      {!online && <button onClick={reset}>{status === 'idle' ? 'Jugar' : 'Reiniciar'}</button>}
      {!online && (status === 'playing' || status === 'paused') && <button onClick={toggle}>{status === 'paused' ? 'Continuar' : 'Pausar'}</button>}
      {status === 'dead' && <button disabled={!hud.respawn} onClick={() => { respawn.current = true; angle.current = null }}>Reaparecer</button>}
      {!online && <label>Color <select value={skin} onChange={event => {
        const color = Number(event.target.value)
        setSkin(color)
        game.current.worms[0].color = color
      }}>
        <option value={0xbda1ff}>Violeta</option><option value={0x76adff}>Azul</option><option value={0x75f4a9}>Verde</option>
      </select></label>}
      {!online && <label>Patrón <select value={pattern} onChange={event => {
        setPattern(event.target.value)
        localStorage.setItem('arena-pattern', event.target.value)
      }}>
        <option value="solid">Sólido</option><option value="arcade">Bandas arcade</option><option value="neon">Degradado neón</option>
      </select></label>}
      <button aria-pressed={audio.muted} onClick={audio.toggle}>Silencio</button>
    </div>
    <p>Apunta con el puntero, el dedo o WASD. Mantén Espacio o Impulso para acelerar a cambio de 2 de masa por segundo.</p>
    <h2>Masa en vivo</h2><ol>{hud.leaders.map(entry => <li key={entry.alias}>{entry.alias} · {entry.mass}</li>)}</ol>
    </>} />
  </section>
}
