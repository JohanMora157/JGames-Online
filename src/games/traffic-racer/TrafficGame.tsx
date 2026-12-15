import { ControlHint, GameLayout, isInteractiveControl } from '../core/GameLayout'
import { useEffect, useRef, useState } from 'react'
import Phaser from 'phaser'
import { useRanking } from '../../features/leaderboard/useRanking'
import { RecordForm } from '../../features/leaderboard/RecordForm'
import { createTraffic, stepTraffic, type LaneChange } from '../../../supabase/functions/_shared/traffic'

import { createRoadRun, keepFairSharedRow, roadNames, stepRoadRun, vehicles, type Road, type RoadRun } from '../../../supabase/functions/_shared/roadRun'

const laneX = (lane: number, lanes = 3) => 30 + (lane + .5) * 420 / lanes
const scenery = {
  highway: { shoulder: 0x152c26, surface: 0x26323e, marking: 0xffb66c },
  city: { shoulder: 0x20273d, surface: 0x303345, marking: 0x8edcff },
  desert: { shoulder: 0x5b3927, surface: 0x39333a, marking: 0xffd484 },
  rural: { shoulder: 0x253d28, surface: 0x2d3537, marking: 0xbce07e },
}

import type { MatchProps } from '../core/match'
import { useMatchSync } from '../core/useMatchSync'
import { packRace, parseLane, parseRace, type TrafficFrame } from './network'

export default function TrafficGame({ online, onEnd }: MatchProps) {
  const sync = useMatchSync<number, TrafficFrame, TrafficFrame | ReturnType<typeof packRace>>(online, 'traffic', parseLane, parseRace, 2)
  const desired = useRef(1)
  const seat = online ? online.players.indexOf(online.me) : 0
  const seed = useRef(crypto.getRandomValues(new Uint32Array(1))[0])
  const race = useRef<TrafficFrame>({ racers: online?.players.map(() => createTraffic(seed.current)) ?? [], winner: null })
  const network = useRef(sync)
  useEffect(() => { network.current = sync }, [sync])
  const match = useRef({ online, seat, onEnd })
  useEffect(() => { match.current = { online, seat, onEnd } }, [online, seat, onEnd])
  const ranking = useRanking('traffic-racer:solo:v1')
  const { log, finish } = ranking
  const rankEvents = useRef({ log, finish })
  useEffect(() => { rankEvents.current = { log, finish } }, [log, finish])
  const board = useRef<HTMLDivElement>(null)
  const model = useRef(createTraffic(0))
  const phase = useRef<'idle' | 'racing' | 'paused' | 'finished'>(online ? 'racing' : 'idle')
  const move = useRef<LaneChange | undefined>(undefined)
  const [ready, setReady] = useState(false)
  const [status, setStatus] = useState(online ? 'racing' : 'idle')
  const [score, setScore] = useState(0)
  const [rivals, setRivals] = useState<string[]>([])
  const [road, setRoad] = useState<Road | 'classic'>('classic')
  const [lanes, setLanes] = useState<3 | 4 | 5>(3)
  const [playingRoad, setPlayingRoad] = useState<Road | null>(null)
  const route = useRef<RoadRun | null>(null)

  function setPhase(next: typeof phase.current) {
    phase.current = next
    move.current = undefined
    setStatus(next)
  }

  async function start() {
    setPhase('idle')
    if (road !== 'classic') {
      route.current = createRoadRun(crypto.getRandomValues(new Uint32Array(1))[0], lanes, road)
      setPlayingRoad(road)
      setScore(0)
      setPhase('racing')
      board.current?.focus()
      return
    }
    route.current = null
    setPlayingRoad(null)
    const seed = await ranking.start()
    if (seed === undefined) return
    model.current = createTraffic(seed)
    setScore(0)
    setPhase('racing')
    board.current?.focus()
  }

  function steer(delta: LaneChange) {
    if (phase.current !== 'racing') return
    if (online) desired.current = Math.max(0, Math.min(2, desired.current + delta))
    else move.current = delta
  }

  useEffect(() => {
    let accumulator = 0
    let previousScore = 0
    let rivalsClock = 0
    let rivalSummary = ''
    let playerX = laneX(1)
    let art: Phaser.GameObjects.Graphics
    const instance = new Phaser.Game({
      type: Phaser.WEBGL,
      parent: board.current!,
      width: 480, height: 720,
      backgroundColor: '#17221c',
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: {
        create(this: Phaser.Scene) { art = this.add.graphics(); setReady(true) },
        update(_time: number, delta: number) {
          const { online, seat, onEnd } = match.current
          const channel = network.current
          if (online && phase.current === 'racing') {
            if (!online.host) {
              channel.send(delta, desired.current)
              const snapshot = channel.frames.current?.data
              if (snapshot?.racers.length === online.players.length) race.current = snapshot
            } else if (channel.ready()) {
              accumulator += Math.min(delta, 100)
              while (accumulator >= 1000 / 30 && race.current.winner === null) {
                accumulator -= 1000 / 30
                const advanced = race.current.racers.map((racer, index) => {
                  if (index !== seat && online.present?.(online.players[index]) === false) return { ...racer, status: 'lost' as const }
                  const target = index === seat ? desired.current : channel.inputs.current.get(online.players[index])?.value ?? 1
                  const direction = Math.sign(target - racer.lane)
                  return stepTraffic(racer, direction === -1 || direction === 1 ? direction : undefined)
                })
                const racers = keepFairSharedRow(advanced)
                const alive = racers.flatMap((racer, index) => racer.status === 'active' ? [index] : [])
                let winner: number | null = null
                if (alive.length === 1) winner = alive[0]
                else if (alive.length === 0 || racers.some(racer => racer.tick >= 9000)) {
                  const points = racers.map((racer, index) => ({ index, distance: racer.distance })).sort((a, b) => b.distance - a.distance)
                  winner = points[0].distance === points[1].distance ? -1 : points[0].index
                }
                race.current = { racers, winner }
              }
              const compact = online.players.every(peer => peer === online.me || channel.inputs.current.get(peer)?.revision === 2)
              channel.send(delta, () => compact ? packRace(race.current) : race.current, race.current.winner !== null)
            }
            model.current = race.current.racers[seat]
            rivalsClock += delta
            if (rivalsClock >= 140) {
              rivalsClock = 0
            const standings = race.current.racers.flatMap((racer, index) => index === seat ? [] : [
              'Rival ' + (index + 1) + ' · ' + Math.floor(racer.distance / 100) * 10 + ' pts · ' +
              (racer.status === 'active' ? 'En carrera' : 'Fuera'),
            ])
            const summary = standings.join('|')
            if (summary !== rivalSummary) { rivalSummary = summary; setRivals(standings) }
            }
            if (race.current.winner !== null) {
              setPhase('finished')
              setStatus(race.current.winner < 0 ? 'tie' : race.current.winner === seat ? 'won' : 'lost')
              onEnd?.()
            }
          } else if (phase.current === 'racing') {
            accumulator += Math.min(delta, 100)
            while (accumulator >= 1000 / 30) {
              if (route.current) {
                const previous = route.current
                route.current = stepRoadRun(previous, move.current)
                if (route.current.lane !== previous.lane || previous.cooldown === 0) move.current = undefined
                accumulator -= 1000 / 30
                if (route.current.lost) { setPhase('finished'); break }
                continue
              }
              const snapshot = model.current
              const next = stepTraffic(snapshot, move.current)
              if (move.current && next.lane !== snapshot.lane) rankEvents.current.log({ tick: next.tick, deltaLane: move.current })
              if (next.lane !== snapshot.lane || next.tick - snapshot.lastChange >= 5) move.current = undefined
              model.current = next
              accumulator -= 1000 / 30
              if (next.status !== 'active') {
                setPhase('finished')
                void rankEvents.current.finish(Math.floor(next.distance / 10), next.tick)
                break
              }
            }
          } else accumulator = 0
          const circuit = route.current
          const snapshot = circuit ?? model.current
          const lanes = circuit?.lanes ?? 3
          const theme = scenery[circuit?.road ?? 'highway']
          const points = Math.floor(snapshot.distance / 10)
          if (previousScore !== points) { previousScore = points; setScore(points) }
          art.clear()
          art.fillStyle(theme.shoulder).fillRect(0, 0, 480, 720)
          art.fillStyle(theme.surface).fillRect(24, 0, 432, 720)
          art.fillStyle(theme.marking).fillRect(27, 0, 5, 720).fillRect(448, 0, 5, 720)
          for (let divider = 1; divider < lanes; divider++) {
            const line = 30 + divider * 420 / lanes
            art.fillStyle(0xbdc7d7, .6)
            for (let y = snapshot.distance % 86 - 86; y < 720; y += 86) art.fillRect(line - 2, y, 4, 42)
          }
          function car(x: number, y: number, color: number, width = 56, length = 74) {
            art.fillStyle(0x0c1116, .55).fillRoundedRect(x - width / 2 + 4, y - length / 2 + 6, width + 5, length, 8)
            art.fillStyle(0x10131b)
            for (const wheel of [-1, 1]) {
              art.fillRoundedRect(x + wheel * width / 2 - 4, y - length / 3, 8, 15, 2)
              art.fillRoundedRect(x + wheel * width / 2 - 4, y + length / 5, 8, 15, 2)
            }
            art.fillStyle(color).fillRoundedRect(x - width / 2 + 3, y - length / 2, width - 6, length, 10)
            art.fillStyle(0x22384f).fillRoundedRect(x - width / 3, y - length / 4, width / 1.5, length / 4, 5)
            art.fillStyle(0xffefbf).fillRect(x - width / 3, y - length / 2 + 5, 7, 4).fillRect(x + width / 3 - 7, y - length / 2 + 5, 7, 4)
          }
          if (circuit) {
            for (const other of circuit.cars) {
              const vehicle = vehicles[other.kind]
              car(laneX(other.lane, lanes), other.y, vehicle.color, vehicle.width, vehicle.length)
            }
          } else snapshot.cars.forEach(other => car(laneX(other.lane, lanes), other.y, other.lane % 2 ? 0xff7992 : 0x76adff))
          playerX += (laneX(snapshot.lane, lanes) - playerX) * Math.min(1, delta / 38)
          car(playerX, 605, 0xffb66c)
        },
      },
    })
    const pause = () => { if (!match.current.online && phase.current === 'racing') setPhase('paused') }
    window.addEventListener('blur', pause)
    return () => { window.removeEventListener('blur', pause); instance.destroy(true) }
  }, [])

  return <div className="game-input" onKeyDown={event => {
    if (event.key === 'Escape' && !online && (status === 'racing' || status === 'paused')) setPhase(status === 'racing' ? 'paused' : 'racing')
    if (isInteractiveControl(event.target)) return
    if (event.key === 'ArrowLeft' || event.key.toLowerCase() === 'a') { event.preventDefault(); steer(-1) }
    if (event.key === 'ArrowRight' || event.key.toLowerCase() === 'd') { event.preventDefault(); steer(1) }
  }}>
    <GameLayout touch={<div className="filters"><button aria-label="Cambiar a la izquierda" onClick={() => steer(-1)}>←</button><button aria-label="Cambiar a la derecha" onClick={() => steer(1)}>→</button></div>}
      mode={online ? 'En línea' : playingRoad ? `${roadNames[playingRoad]} · práctica` : 'Clásica · clasificatoria'} ranked={!online && !playingRoad} controls={<><ControlHint keys={['A','D','←','→']}>Cambiar de carril</ControlHint></>} board={
<div ref={board} className="snake-board traffic-board" tabIndex={0} aria-label="Carretera de Traffic Racer" />
    } panel={<>
<strong>Distancia: {score}</strong>
      <p role="status">{status === 'won' ? 'Ganaste la carrera' : status === 'lost' ? 'Fin de la carrera · ganó otro jugador' : status === 'tie' ? 'Empate' : status === 'finished' ? 'Fin de la carrera' : status === 'paused' ? 'En pausa' : status === 'racing' ? 'En carrera' : 'Listo para correr'}</p>
      {!online && (status === 'idle' || status === 'finished') && <div className="road-settings">
        <label htmlFor="traffic-road">Carretera</label>
        <select id="traffic-road" value={road} onChange={event => setRoad(event.target.value as Road | 'classic')}>
          <option value="classic">Clásica · clasificatoria</option>
          {Object.entries(roadNames).map(([value, name]) => <option key={value} value={value}>{name} · práctica</option>)}
        </select>
        {road !== 'classic' && <label>Carriles <select value={lanes} onChange={event => setLanes(Number(event.target.value) as 3 | 4 | 5)}>
          <option value={3}>3</option><option value={4}>4</option><option value={5}>5</option>
        </select></label>}
      </div>}
      {!online && <div className="filters">
        <button disabled={!ready || ranking.starting} onClick={start}>{ranking.starting ? 'Conectando al ranking…' : status === 'idle' ? 'Jugar' : 'Reiniciar'}</button>
        {(status === 'racing' || status === 'paused') && <button onClick={() => setPhase(status === 'racing' ? 'paused' : 'racing')}>{status === 'racing' ? 'Pausar' : 'Continuar'}</button>}
      </div>}
      {!online && !playingRoad && <RecordForm ranking={ranking} />}
      {online && rivals.length > 0 && <ul>{rivals.map(text => <li key={text.split(' · ')[0]}>{text}</li>)}</ul>}
      <p>Esquiva los autos con A/D, las flechas o los botones táctiles.</p>
    </>} />
  </div>
}
