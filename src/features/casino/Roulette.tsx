import { useState, type CSSProperties } from 'react'
import { money } from './api'
import type { Props } from './Tables'
export const order = [
  0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22,
  18, 29, 7, 28, 12, 35, 3, 26,
]
const red = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]
const color = (n: number) => (!n ? '#12724e' : red.includes(n) ? '#a72b39' : '#171e24')
const outside: Record<string, string> = {
  red: 'Rojo',
  black: 'Negro',
  even: 'Par',
  odd: 'Impar',
  low: '1–18',
  high: '19–36',
  d1: 'Docena 1',
  d2: 'Docena 2',
  d3: 'Docena 3',
  c1: 'Columna 1',
  c2: 'Columna 2',
  c3: 'Columna 3',
}
export function Wheel({ n }: { n?: number }) {
  const angle = n === undefined ? 0 : (order.indexOf(n) * 360) / 37
  return (
    <svg
      className={'wheel' + (n === undefined ? ' still' : '')}
      viewBox="-162 -162 324 324"
      style={{ '--stop': angle + 'deg' } as CSSProperties}
    >
      <circle r="154" fill="#5f331b" stroke="#e8c678" strokeWidth="7" />
      <g className="disc">
        {order.map((v, i) => (
          <g key={v} transform={'rotate(' + (360 * i) / 37 + ')'}>
            <path d="M-12.5 -147H12.5L7.6 -90H-7.6Z" fill={color(v)} stroke="#efd392" />
            <text y="-123" textAnchor="middle" fill="white" fontSize="13">
              {v}
            </text>
          </g>
        ))}
      </g>
      <circle r="87" fill="#3b2519" stroke="#c3944c" strokeWidth="5" />
      <circle r="72" stroke="#cfad68" fill="#12372c" />
      <text y="14" textAnchor="middle" fill="#ffdf91" fontSize="48">
        {n ?? '✦'}
      </text>
      {n !== undefined && (
        <g className="ball">
          <circle cy="-102" r="7" fill="ivory" stroke="#997338" />
        </g>
      )}
    </svg>
  )
}
export default function Roulette({ s, send, busy }: Props) {
  const [chip, pick] = useState(100)
  const [stack, set] = useState<[string, number][]>([])
  const [full, toggle] = useState(false)
  const bets: Record<string, number> = {}
  for (const [key, value] of stack) bets[key] = (bets[key] ?? 0) + value
  const amount = stack.reduce((sum, x) => sum + x[1], 0)
  const last = s.last?.game === 'roulette' ? s.last : null
  const n = s.table ? s.table.result?.number : last?.number
  const locked = !!s.reserved || !!(s.table && s.table.players.length < 2)
  return (
    <div className="c-layout roulette-layout">
      <div className="c-felt">
        <Wheel key={String(n) + '-' + s.rounds} n={n} />
        <strong>
          {n === undefined
            ? 'Ruleta europea'
            : n + ' · ' + (!n ? 'Verde' : red.includes(n) ? 'Rojo' : 'Negro')}
        </strong>
        {last && (
          <div role="status">
            Última apuesta {money(last.amount)} · Retorno {money(last.gross)} · Neto {money(last.net)}
            <br />
            {Object.entries(last.bets ?? {})
              .map(([k, v]) => (outside[k] ?? k) + ' · ' + money(v))
              .join(' / ')}
          </div>
        )}
        {s.reserved > 0 && <p>Confirmado · {money(s.reserved)} en juego</p>}
      </div>
      <fieldset className="c-panel" disabled={busy || locked}>
        <div className="c-row wheel-chips">
          {[100, 500, 1000, 5000, 10000].map((x) => (
            <button key={x} aria-pressed={x === chip} onClick={() => pick(x)}>
              {money(x)}
            </button>
          ))}
        </div>
        {amount > 0 && (
          <div className="selection">
            {Object.entries(bets)
              .map(([k, v]) => (outside[k] ?? k) + ' · ' + money(v))
              .join(' / ')}
          </div>
        )}
        <button onClick={() => toggle(!full)}>{full ? 'Apuestas externas' : 'Elegir número'}</button>
        <div className={'bet-grid' + (full ? ' full' : '')}>
          {(full ? Array.from({ length: 37 }, (_, i) => String(i)) : Object.keys(outside)).map((k) => (
            <button
              key={k}
              style={full ? { background: color(+k), outline: n === +k ? '2px solid gold' : '' } : undefined}
              disabled={amount + chip > Math.min(10000, s.balance)}
              onClick={() => set([...stack, [k, chip]])}
            >
              {outside[k] ?? k}
              {!!bets[k] && <small> · {bets[k]}</small>}
            </button>
          ))}
        </div>
        <details>
          <summary>Probabilidades y pagos</summary>
          <p>Pleno 1/37 ×36 · Docena o columna 12/37 ×3 · Resto 18/37 ×2. El 0 solo paga pleno.</p>
        </details>
        <div className="c-row">
          <button disabled={!amount} onClick={() => set(stack.slice(0, -1))}>
            Deshacer
          </button>
          <button disabled={!amount} onClick={() => set([])}>
            Limpiar
          </button>
        </div>
        <button
          className="c-primary"
          disabled={!amount || amount > s.balance}
          onClick={() => send({ op: 'roulette', bets, tableRev: s.table?.rev })}
        >
          {s.table ? 'Confirmar' : 'Girar'} · {money(amount)}
        </button>
      </fieldset>
    </div>
  )
}
