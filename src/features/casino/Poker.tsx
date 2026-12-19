import { useState } from 'react'
import type { Props } from './Tables'
import { money } from './api'
import { Cards } from './Cards'

export default function Poker({ s, send, busy }: Props) {
  const t = s.table!
  const r = t.result
  const [amount, set] = useState(1000)
  const [raiseTo, raise] = useState(0)
  const mine = r?.turn === s.seat
  const act = (move: string) =>
    send({ op: 'poker', move, tableRev: t.rev, ...(move === 'raise' ? { raiseTo } : {}) })
  const players = [...t.players].sort((a, b) => ((a.seat - s.seat + 6) % 6) - ((b.seat - s.seat + 6) % 6))
  const last = s.last?.game === 'poker' ? s.last : null
  const cards = s.wager?.cards ?? (!r?.turn ? last?.cards : undefined)
  return (
    <div className="c-layout">
      <div className="c-felt poker-table">
        <div className="opponents">
          {players.slice(1).map((p) => (
            <div className={r?.turn === p.seat ? 'acting' : ''} key={p.seat}>
              <strong>
                {p.seat} · {p.nick}
              </strong>
              {p.seat === r?.button ? ' Ⓓ' : ''}
              {p.seat === r?.small ? ' · CP' : p.seat === r?.big ? ' · CG' : ''}
              <div>
                {money(p.stack)} · {p.fold ? 'Retirado' : (p.bet ?? 0)}
              </div>
              {r?.shown?.[p.seat] && <Cards values={r.shown[p.seat]} />}
            </div>
          ))}
        </div>
        <strong>{r?.turn ? 'Bote · ' + money(r.pot) : 'Texas Hold’em'}</strong>
        {r?.board && <Cards values={r.board} />}
        {cards && <Cards values={cards} />}
        <div className={mine ? 'acting' : ''}>
          {s.seat} · Tú {s.seat === r?.button ? 'Ⓓ' : ''}
          {s.seat === r?.small ? ' · CP' : s.seat === r?.big ? ' · CG' : ''} · Stack {money(s.stack)} ·
          Reserva {money(s.reserved)}
        </div>
        <div role="status">
          {mine
            ? 'Tu turno'
            : r?.turn
              ? 'Turno del asiento ' + r.turn
              : last
                ? 'Retorno ' + money(last.gross) + ' · Neto ' + money(last.net)
                : 'Esperando confirmaciones'}
        </div>
      </div>
      <fieldset className="c-panel" disabled={busy || !!s.closing}>
        {!r?.turn ? (
          <>
            {!s.stack && (
              <label>
                Entrada · {money(amount)}
                <input
                  type="range"
                  min="1000"
                  step="100"
                  max="10000"
                  value={amount}
                  onChange={(e) => set(Number(e.target.value))}
                />
              </label>
            )}
            <button
              className="c-primary"
              disabled={!!s.wager || (!s.stack && amount > s.balance)}
              onClick={() => send({ op: 'buy', amount: s.stack ? 0 : amount, tableRev: t.rev })}
            >
              {s.wager ? 'Listo' : s.stack ? 'Otra mano' : 'Confirmar entrada'}
            </button>
            {r?.prizes?.map(
              (prize, i) =>
                prize > 0 && (
                  <p key={i}>
                    Asiento {i + 1} · {money(prize)}
                  </p>
                ),
            )}
          </>
        ) : (
          <fieldset disabled={!mine} className="c-row">
            <button onClick={() => act('fold')}>Retirarme</button>
            <button onClick={() => act(r.call ? 'call' : 'check')}>
              {r.call ? 'Igualar ' + money(Math.min(s.stack, r.call)) : 'Pasar'}
            </button>
            <button disabled={!r.raise && s.stack > r.call} onClick={() => act('allin')}>
              All-in
            </button>
            {r.raise && r.max >= r.min && (
              <>
                <label>
                  Total de calle · {r.min} a {r.max}
                  <input
                    type="number"
                    min={r.min}
                    max={r.max}
                    value={raiseTo || ''}
                    onChange={(e) => raise(Number(e.target.value))}
                  />
                </label>
                <button
                  disabled={raiseTo < r.min || raiseTo > r.max || !Number.isInteger(raiseTo)}
                  onClick={() => act('raise')}
                >
                  {r.price ? 'Subir' : 'Apostar'}
                </button>
              </>
            )}
          </fieldset>
        )}
        <p>
          Ciegas 50 / 100 · Sin comisión. Al vencer el turno, pasas si es posible o te retiras. El stack
          restante vuelve a tu saldo al salir.
        </p>
      </fieldset>
    </div>
  )
}
