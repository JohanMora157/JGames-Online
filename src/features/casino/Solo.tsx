import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { Mines } from './Mines'
import { Reels, Plinko } from './Art'
import { boards, choices, money, type Command, type Session } from './api'

const dots = ['', '5', '19', '159', '1379', '13579', '134679']
export function Pair({ faces = [5, 3] }: { faces?: number[] }) {
  return (
    <div className="c-pair">
      {faces.map((face, i) => (
        <div key={i} className="c-die" aria-label={'Dado ' + face} role="img">
          {Array.from({ length: 9 }, (_, j) => (
            <i key={j} style={{ visibility: dots[face].includes(String(j + 1)) ? 'visible' : 'hidden' }} />
          ))}
        </div>
      ))}
    </div>
  )
}

export default function Solo({
  s,
  send,
  busy,
  game,
}: {
  game: string
  s: Session
  send: (cmd: Command) => void
  busy: boolean
}) {
  const [choice, pick] = useState<keyof typeof choices>('low')
  const [chips, set] = useState([1000])
  const amount = chips.reduce((a, b) => a + b, 0)
  const [count, setCount] = useState(5)
  const mines = game === 'mines'
  const pending = s.pending
  const hits = pending?.safe.length ?? 0
  const dice = game === 'dice'
  const last = s.last?.game === game ? s.last : null
  const cap = Math.min(10000, s.balance)
  return (
    <div className="c-layout">
      <div className="c-felt">
        <span>✦　 {boards[game]}　 ✦</span>
        {mines ? (
          <Mines s={s} send={send} busy={busy} />
        ) : dice ? (
          <Pair key={s.rounds} faces={last?.faces} />
        ) : game === 'slots' ? (
          <Reels key={s.rounds} faces={last?.faces ?? [0, 1, 2]} />
        ) : (
          <Plinko key={s.rounds} steps={last?.faces ?? []} />
        )}
        <div role="status">
          {pending ? (
            'Seguras ' + hits + ' de 8'
          ) : last ? (
            <>
              <strong>
                {dice ? (
                  <>
                    {last.faces.join(' + ')} = {last.faces[0] + last.faces[1]} ·{' '}
                    {choices[last.choice as keyof typeof choices]}
                  </>
                ) : last.net > 0 ? (
                  'Ganancia'
                ) : last.net === 0 ? (
                  'Devolución'
                ) : (
                  'Pérdida'
                )}
              </strong>
              <div>
                Apuesta {money(last.amount)} · Retorno {money(last.gross)} · Neto {money(last.net)}
              </div>
              {last.position && 'Puesto al liquidar · ' + last.position}
            </>
          ) : dice ? (
            'Elige una predicción y lanza'
          ) : (
            'Elige tus fichas'
          )}
        </div>
      </div>
      <fieldset disabled={busy} className="c-panel">
        {pending ? (
          <>
            <p>
              Segura en el próximo toque · {25 - pending.count - hits}/{25 - hits}. Quedan {8 - hits} aciertos
              hasta el cobro automático.
            </p>
            <button className="c-primary" disabled={!hits} onClick={() => send({ op: 'cash' })}>
              Cobrar {money(pending.cash)}
            </button>
            {hits === 0 && <small>Revela una casilla segura antes de cobrar.</small>}
          </>
        ) : (
          <>
            {mines ? (
              <>
                <div className="c-row">
                  {[3, 5, 8].map((m) => (
                    <button key={m} aria-pressed={m === count} onClick={() => setCount(m)}>
                      {m} minas
                    </button>
                  ))}
                </div>
                <p>
                  Primer toque seguro · {25 - count}/25. Cobro según la probabilidad inversa, redondeado hacia
                  abajo. Automático a los 8 aciertos.
                </p>
              </>
            ) : dice ? (
              <>
                <div className="c-row">
                  {Object.entries(choices).map(([id, label]) => (
                    <button
                      key={id}
                      aria-pressed={choice === id}
                      onClick={() => pick(id as keyof typeof choices)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <p>
                  {choice === 'seven' ? '6 de 36 · ×6' : '15 de 36 · ×12/5'} · Retorno si aciertas{' '}
                  <b>{money(choice === 'seven' ? amount * 6 : (amount * 12) / 5)}</b>
                </p>
              </>
            ) : game === 'slots' ? (
              <p>
                Solo la línea central. Cada símbolo tiene probabilidad 1/6. Tres hojas ×10, lunas ×14, soles
                ×18, gemas ×22, estrellas ×26 o coronas ×36. Pareja ×1. Distintos ×0.
              </p>
            ) : (
              <p>
                Ocho rebotes al 50 %. De izquierda a derecha, 1, 8, 28, 56, 70, 56, 28, 8 y 1 rutas de 256.
                Los valores de las ranuras multiplican tu importe.
              </p>
            )}
            <div className="c-row">
              {[100, 500, 1000, 5000, 10000].map((chip, i) => (
                <button
                  className="c-chip"
                  key={chip}
                  style={
                    { '--chip': ['#44638d', '#99374c', '#26735a', '#764885', '#8c5519'][i] } as CSSProperties
                  }
                  disabled={amount + chip > cap}
                  onClick={() => set([...chips, chip])}
                >
                  {money(chip)}
                </button>
              ))}
            </div>
            <p>
              Importe <strong>{money(amount)}</strong> · 100 a 10.000
            </p>
            <div className="c-row">
              <button disabled={!amount} onClick={() => set(chips.slice(0, -1))}>
                Deshacer
              </button>
              <button disabled={!amount} onClick={() => set([])}>
                Limpiar
              </button>
            </div>
            <button
              className="c-primary"
              disabled={!amount || amount > cap}
              onClick={() => send({ op: game, amount, ...(dice ? { choice } : mines ? { count } : {}) })}
            >
              {mines ? 'Abrir tablero' : dice ? 'Lanzar dados' : game === 'slots' ? 'Girar' : 'Soltar bola'}
            </button>
            {amount > cap ? 'Elige un importe menor.' : !amount ? 'Añade una ficha.' : null}
          </>
        )}
        <Link to={'/casino/clasificaciones?juego=' + game}>Top 10 de {boards[game]} ↗</Link>
      </fieldset>
    </div>
  )
}
