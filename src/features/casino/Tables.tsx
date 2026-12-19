import { useEffect, useState } from 'react'
import { supabase } from '../../services/supabase'
import { boards, type Command, type Session } from './api'

export type Props = { s: Session; send: (cmd: Command) => void; busy: boolean }
export function Lobby({
  game,
  invite,
  send,
  busy,
}: {
  game: string
  invite: string
  send: Props['send']
  busy: boolean
}) {
  const [page, setPage] = useState(0)
  const [rows, setRows] = useState<
    { code: string; occupied: number; capacity: number; phase: string }[] | null
  >()
  useEffect(() => {
    if (invite || !supabase) return
    let live = true
    void supabase.rpc('casino_tables', { kind: game, page_no: page }).then(({ error, data }) => {
      if (live) setRows(error ? null : data)
    })
    return () => {
      live = false
    }
  }, [game, invite, page])
  const enter = (mode: string, code?: string) => send({ op: 'enter', mode, game, code })
  return (
    <fieldset disabled={busy} className="c-panel">
      <h1>{invite ? 'Invitación' : boards[game]}</h1>
      {!invite && (
        <>
          <div className="c-row">
            {[
              ['quick', 'Partida rápida'],
              ['private', 'Crear privada'],
              ['public', 'Crear pública'],
            ].map(([k, v]) => (
              <button key={k} onClick={() => enter(k)}>
                {v}
              </button>
            ))}
          </div>
          <h2>Mesas públicas</h2>
          {rows === null
            ? 'Listado no disponible'
            : !rows
              ? 'Buscando…'
              : !rows.length
                ? 'Sin mesas disponibles'
                : rows.map((row) => (
                    <button
                      key={row.code}
                      disabled={row.phase !== 'waiting' || row.occupied === row.capacity}
                      onClick={() => enter('join', row.code)}
                    >
                      {row.code} · {row.occupied}/{row.capacity} ·{' '}
                      {row.phase === 'waiting' ? 'En espera' : 'En curso'}
                    </button>
                  ))}
          <div className="c-row">
            <button disabled={!page} onClick={() => setPage(page - 1)}>
              Anterior
            </button>
            <button disabled={rows?.length !== 12} onClick={() => setPage(page + 1)}>
              Siguiente
            </button>
          </div>
        </>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          enter('join', String(new FormData(e.currentTarget).get('code')).trim().toUpperCase())
        }}
      >
        <input
          name="code"
          required
          aria-label="Código"
          placeholder="Código de mesa"
          defaultValue={invite}
          maxLength={8}
        />
        <button className="c-primary">Unirme</button>
      </form>
    </fieldset>
  )
}

export function Seats({ s, send, busy, time }: Props & { time: number }) {
  const t = s.table!
  const [copied, setCopied] = useState(false)
  const link = location.origin + '/casino/sala/' + t.code
  return (
    <section className="c-panel seat-strip">
      <div className="c-row">
        <strong>
          {boards[t.game]} · <code>{t.code}</code>
        </strong>
        <button
          onClick={() =>
            navigator.clipboard
              .writeText(link)
              .then(() => setCopied(true))
              .catch(() => window.prompt('Copia el enlace', link))
          }
        >
          {copied ? 'Copiado' : 'Copiar enlace'}
        </button>
        <button disabled={busy || !!s.closing} onClick={() => send({ op: 'leave' })}>
          Salir de mesa
        </button>
      </div>
      <div className="c-row">
        {t.players.map((p) => (
          <span key={p.seat}>
            {p.seat} · {p.nick}
            {p.seat === s.seat ? ' (tú)' : ''}
            {p.ready ? ' ✓' : ''}
          </span>
        ))}
        <strong>
          {t.due
            ? Math.max(0, Math.ceil((Date.parse(t.due) - time) / 1000)) + ' s'
            : t.players.length < 2
              ? 'Esperando otra persona'
              : 'Mesa abierta'}
        </strong>
      </div>
      {s.closing && <p>La salida se completará tras liquidar la ronda.</p>}
    </section>
  )
}
