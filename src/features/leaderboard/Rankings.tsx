import { useEffect, useState } from 'react'
import { supabase } from '../../services/supabase'

const boards = [
  { id: 'snake:classic:v1', title: 'Snake clásico' },
  { id: 'traffic-racer:solo:v1', title: 'Traffic Racer' },
]
type Entry = { rank: number; nickname: string; score: number }

function Board({ id, title }: (typeof boards)[number]) {
  const [entries, setEntries] = useState<Entry[] | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!supabase) return
    const controller = new AbortController()
    void supabase.rpc('read_top_scores', { p_board: id }).abortSignal(controller.signal).then(result => {
      if (controller.signal.aborted) return
      if (result.error) setError(true)
      else setEntries(result.data)
    })
    return () => controller.abort()
  }, [id, attempt])
  return <section className="score-board">
    <h2>{title}</h2>
    {!supabase ? <p>Servicio de rankings sin configurar.</p> : error ? <>
      <p role="status">No se pudo consultar la clasificación.</p>
      <button onClick={() => { setError(false); setAttempt(value => value + 1) }}>Reintentar</button>
    </> : !entries ? <p role="status">Consultando récords…</p> : entries.length === 0 ? <p>Aún no hay resultados.</p> :
      <ol>{entries.map(row => <li key={row.rank}><span>{row.nickname}</span><strong>{row.score.toLocaleString('es')}</strong></li>)}</ol>}
  </section>
}

export default function Rankings() {
  return <><section className="intro"><h1>Clasificaciones<span>.</span></h1><p>Los diez mejores récords individuales de cada juego.</p></section>
    <div className="score-grid">{boards.map(board => <Board key={board.id} {...board} />)}</div></>
}
