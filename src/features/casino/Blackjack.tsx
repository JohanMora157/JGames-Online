import { useState } from 'react'
import { Cards, points } from './Cards'
import { money } from './api'
import type { Props } from './Tables'

export default function Blackjack({ s, send, busy }: Props) {
  const [amount, set] = useState(1000)
  const t = s.table
  const last = s.last?.game === 'blackjack' ? s.last : null
  const dealer = t ? t.result?.dealer : last?.dealer
  const turn = t?.result?.turn
  const mine = turn === s.seat && !!turn
  const hands = s.wager?.hands ?? (!s.wager ? last?.hands : undefined)
  const index = s.wager?.index ?? 0
  const hand = hands?.[index]
  const double = hand?.cards.length === 2 && s.balance >= hand.amount
  const split = double && hands?.length === 1 && hand.cards[0] % 13 === hand.cards[1] % 13
  return (
    <div className="c-layout blackjack-layout">
      <div className="c-felt">
        <span>BLACKJACK</span>
        {dealer ? (
          <>
            <strong>Crupier · {points(dealer)}</strong>
            <Cards values={dealer} hidden={!!turn} />
          </>
        ) : (
          <Cards values={[]} hidden />
        )}
        <div className="c-row">
          {hands?.map((h, i) => (
            <div key={i} className={mine && index === i ? 'hand active' : 'hand'}>
              <Cards values={h.cards} />
              <strong>{points(h.cards)} puntos</strong> · {money(h.amount)}
            </div>
          ))}
        </div>
        <div role="status">
          {turn
            ? mine
              ? 'Tu turno · Mano ' + (index + 1)
              : 'Turno del asiento ' + turn
            : s.wager
              ? 'Esperando apuestas'
              : last
                ? 'Retorno ' + money(last.gross) + ' · Neto ' + money(last.net)
                : 'Elige el importe para repartir'}
        </div>
      </div>
      <fieldset className="c-panel" disabled={busy || !!s.closing}>
        {s.reserved ? (
          <>
            <p>Reserva {money(s.reserved)}</p>
            <div className="c-row">
              {[
                ['hit', 'Pedir'],
                ['stand', 'Plantarse'],
                ['double', 'Doblar'],
                ['split', 'Dividir'],
              ].map(([move, label]) => (
                <button
                  key={move}
                  disabled={!mine || (move === 'double' && !double) || (move === 'split' && !split)}
                  onClick={() => send({ op: 'card', move, tableRev: t?.rev })}
                >
                  {label}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <label>
              Entrada · {money(amount)}
              <input
                type="range"
                min={100}
                max={2500}
                step={100}
                value={amount}
                onChange={(e) => set(Number(e.target.value))}
              />
            </label>
            <button
              className="c-primary"
              disabled={amount > s.balance || !!(t && t.players.length < 2)}
              onClick={() => send({ op: 'blackjack', amount, tableRev: t?.rev })}
            >
              Repartir
            </button>
          </>
        )}
        <p>
          Natural ×2,5 · Victoria ×2 · Empate ×1. El crupier se planta en 17 suave. Una división, una carta
          para cada as dividido. Las probabilidades dependen de cartas y decisiones.
        </p>
      </fieldset>
    </div>
  )
}
