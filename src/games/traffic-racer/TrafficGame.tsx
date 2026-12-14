import { useEffect, useRef, useState } from 'react'
import Phaser from 'phaser'
import { useRanking } from '../../features/leaderboard/useRanking'
import { RecordForm } from '../../features/leaderboard/RecordForm'
import { createTraffic, stepTraffic, type LaneChange } from '../../../supabase/functions/_shared/traffic'

const laneX = (lane: number) => 100 + lane * 140

export default function TrafficGame() {
  const ranking = useRanking('traffic-racer:solo:v1')
  const { log, finish } = ranking
  const rankEvents = useRef({ log, finish })
  useEffect(() => { rankEvents.current = { log, finish } }, [log, finish])
  const board = useRef<HTMLDivElement>(null)
  const model = useRef(createTraffic(0))
  const phase = useRef<'idle' | 'racing' | 'paused' | 'finished'>('idle')
  const move = useRef<LaneChange | undefined>(undefined)
  const [ready, setReady] = useState(false)
  const [status, setStatus] = useState('idle')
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
    if (phase.current === 'racing') move.current = delta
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
          if (phase.current === 'racing') {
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
    const pause = () => { if (phase.current === 'racing') setPhase('paused') }
    window.addEventListener('blur', pause)
    return () => { window.removeEventListener('blur', pause); instance.destroy(true) }
  }, [])

  return <div className="snake-layout" onKeyDown={event => {
    if (event.key === 'Escape' && (status === 'racing' || status === 'paused')) setPhase(status === 'racing' ? 'paused' : 'racing')
    if (event.key === 'ArrowLeft' || event.key.toLowerCase() === 'a') { event.preventDefault(); steer(-1) }
    if (event.key === 'ArrowRight' || event.key.toLowerCase() === 'd') { event.preventDefault(); steer(1) }
  }}>
    <div ref={board} className="snake-board traffic-board" tabIndex={0} aria-label="Carretera de Traffic Racer" />
    <aside className="snake-panel"><strong>Distancia: {score}</strong>
      <p role="status">{status === 'finished' ? 'Fin de la carrera' : status === 'paused' ? 'En pausa' : status === 'racing' ? 'En carrera' : 'Listo para correr'}</p>
      <div className="filters">
        <button disabled={!ready || ranking.starting} onClick={start}>{status === 'idle' ? 'Jugar' : 'Reiniciar'}</button>
        {(status === 'racing' || status === 'paused') && <button onClick={() => setPhase(status === 'racing' ? 'paused' : 'racing')}>{status === 'racing' ? 'Pausar' : 'Continuar'}</button>}
      </div>
      <RecordForm ranking={ranking} />
      <p>Esquiva los autos con A/D, las flechas o los botones táctiles.</p>
      <div className="filters"><button aria-label="Cambiar a la izquierda" onClick={() => steer(-1)}>←</button><button aria-label="Cambiar a la derecha" onClick={() => steer(1)}>→</button></div>
    </aside>
  </div>
}
