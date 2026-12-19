import { useEffect, useState } from 'react'
import { supabase } from '../../services/supabase'
import { money, boards } from './api'
import { Link } from 'react-router-dom'

export default function Rank({ board }: { board: string }) {
  const [rows, setRows] = useState<{ nick: string; value: number }[] | null>()
  useEffect(() => {
    let active = true
    if (supabase)
      void supabase.rpc('casino_top', { board }).then(({ data, error }) => {
        if (active) setRows(error ? null : data)
      })
    return () => {
      active = false
    }
  }, [board])
  return (
    <section>
      <h1>Clasificaciones</h1>
      <div className="c-row">
        {Object.entries(boards).map(([id, name]) => (
          <Link aria-current={id === board} key={id} to={'/casino/clasificaciones?juego=' + id}>
            {name}
          </Link>
        ))}
      </div>
      <p>{board === 'general' ? 'Saldo final superior a 50.000' : 'Ganancia neta por ronda'}</p>
      {!supabase || rows === null ? (
        'Clasificación no disponible'
      ) : !rows ? (
        'Consultando…'
      ) : !rows.length ? (
        'Todavía no hay récords'
      ) : (
        <ol>
          {rows.map(({ nick, value }, i) => (
            <li key={i}>
              {nick} <strong>{money(value)}</strong>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
