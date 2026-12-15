import { ControlHint, GameLayout } from '../core/GameLayout'
import { useEffect, useRef, useState } from 'react'
import Phaser from 'phaser'
import { useRanking } from '../../features/leaderboard/useRanking'
import { RecordForm } from '../../features/leaderboard/RecordForm'
import { createTraffic, stepTraffic, type LaneChange, type Traffic } from '../../../supabase/functions/_shared/traffic'

const laneX = (lane: number) => 100 + lane * 140

import type { MatchProps } from '../core/match'
import { record, useMatchSync, within } from '../core/useMatchSync'

type TrafficFrame = { racers: Traffic[]; winner: number | null }
function parseLane(value: unknown) { return within(value, 0, 2) && Number.isInteger(value) ? value : null }
function parseRace(value: unknown): TrafficFrame | null {
  const frame = record(value)
  if (!frame || !Array.isArray(frame.racers) || frame.racers.length < 2 || frame.racers.length > 4 ||
    (frame.winner !== null && !within(frame.winner, -1, 3))) return null
  const valid = frame.racers.every(racer => {
    const row = record(racer)
    return row && within(row.distance, 0, 500_000) && parseLane(row.lane) !== null && Array.isArray(row.cars) &&
      row.cars.length < 35 && row.cars.every(car => {
        const item = record(car)
        return item && parseLane(item.lane) !== null && within(item.y, -100, 800)
      })
  })
  return valid ? value as TrafficFrame : null
}

export default function TrafficGame({ online, onEnd }: MatchProps) {
  const sync = useMatchSync(online, 'traffic', parseLane, parseRace)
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

  function setPhase(next: typeof phase.current) {
    phase.current = next
    move.current = undefined
    setStatus(next)
  }

  async function start() {
    setPhase('idle')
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
                const racers = race.current.racers.map((racer, index) => {
                  if (index !== seat && online.present?.(online.players[index]) === false) return { ...racer, status: 'lost' as const }
                  const target = index === seat ? desired.current : channel.inputs.current.get(online.players[index])?.value ?? 1
                  const direction = Math.sign(target - racer.lane)
                  return stepTraffic(racer, direction === -1 || direction === 1 ? direction : undefined)
                })
                const alive = racers.flatMap((racer, index) => racer.status === 'active' ? [index] : [])
                let winner: number | null = null
                if (alive.length === 1) winner = alive[0]
                else if (alive.length === 0 || racers.some(racer => racer.tick >= 9000)) {
                  const points = racers.map((racer, index) => ({ index, distance: racer.distance })).sort((a, b) => b.distance - a.distance)
                  winner = points[0].distance === points[1].distance ? -1 : points[0].index
                }
                race.current = { racers, winner }
              }
              channel.send(delta, race.current, race.current.winner !== null)
            }
            model.current = race.current.racers[seat]
            if (race.current.winner !== null) {
              setPhase('finished')
              setStatus(race.current.winner < 0 ? 'tie' : race.current.winner === seat ? 'won' : 'lost')
              onEnd?.()
            }
          } else if (phase.current === 'racing') {
            accumulator += Math.min(delta, 100)
            while (accumulator >= 1000 / 30) {
              const snapshot = model.current
              const next = stepTraffic(snapshot, move.current)
              if (move.current && next.lane !== snapshot.lane) rankEvents.current.log({ tick: next.tick, deltaLane: move.current })
              move.current = undefined
              model.current = next
              accumulator -= 1000 / 30
              if (next.status !== 'active') {
                setPhase('finished')
                void rankEvents.current.finish(Math.floor(next.distance / 10), next.tick)
                break
              }
            }
          } else accumulator = 0
          const snapshot = model.current
          const points = Math.floor(snapshot.distance / 10)
          if (previousScore !== points) { previousScore = points; setScore(points) }
          art.clear()
          art.fillStyle(0x242c37).fillRect(24, 0, 432, 720)
          art.fillStyle(0xffb66c).fillRect(27, 0, 5, 720).fillRect(448, 0, 5, 720)
          for (const line of [170, 310]) {
            art.fillStyle(0xbdc7d7, .6)
            for (let y = snapshot.distance % 86 - 86; y < 720; y += 86) art.fillRect(line - 2, y, 4, 42)
          }
          function car(x: number, y: number, color: number) {
            art.fillStyle(0x10131b).fillRoundedRect(x - 37, y - 44, 74, 88, 11)
            art.fillStyle(color).fillRoundedRect(x - 31, y - 45, 62, 90, 13)
            art.fillStyle(0x263b56).fillRoundedRect(x - 23, y - 23, 46, 25, 8)
            art.fillStyle(0xffefbf).fillRect(x - 23, y - 39, 7, 7).fillRect(x + 16, y - 39, 7, 7)
          }
          snapshot.cars.forEach(other => car(laneX(other.lane), other.y, other.lane % 2 ? 0xff7992 : 0x76adff))
          playerX += (laneX(snapshot.lane) - playerX) * Math.min(1, delta / 38)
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
    if (event.key === 'ArrowLeft' || event.key.toLowerCase() === 'a') { event.preventDefault(); steer(-1) }
    if (event.key === 'ArrowRight' || event.key.toLowerCase() === 'd') { event.preventDefault(); steer(1) }
  }}>
    <GameLayout mode={online ? 'En línea' : 'Carrera individual'} ranked controls={<><ControlHint keys={['A','D','←','→']}>Cambiar de carril</ControlHint></>} board={
<div ref={board} className="snake-board traffic-board" tabIndex={0} aria-label="Carretera de Traffic Racer" />
    } panel={<>
<strong>Distancia: {score}</strong>
      <p role="status">{status === 'won' ? 'Ganaste la carrera' : status === 'lost' ? 'Fin de la carrera · ganó otro jugador' : status === 'tie' ? 'Empate' : status === 'finished' ? 'Fin de la carrera' : status === 'paused' ? 'En pausa' : status === 'racing' ? 'En carrera' : 'Listo para correr'}</p>
      {!online && <div className="filters">
        <button disabled={!ready || ranking.starting} onClick={start}>{status === 'idle' ? 'Jugar' : 'Reiniciar'}</button>
        {(status === 'racing' || status === 'paused') && <button onClick={() => setPhase(status === 'racing' ? 'paused' : 'racing')}>{status === 'racing' ? 'Pausar' : 'Continuar'}</button>}
      </div>}
      {!online && <RecordForm ranking={ranking} />}
      <div className="filters"><button aria-label="Cambiar a la izquierda" onClick={() => steer(-1)}>←</button><button aria-label="Cambiar a la derecha" onClick={() => steer(1)}>→</button></div>
      <p>Esquiva los autos con A/D, las flechas o los botones táctiles.</p>
    </>} />
  </div>
}
