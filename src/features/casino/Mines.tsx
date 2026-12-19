import type { Command, Session } from './api'
import { SymbolArt } from './Art'
export function Mines({ s, busy, send }: { s: Session; busy: boolean; send: (cmd: Command) => void }) {
  const round = s.pending ?? (s.last?.game === 'mines' ? s.last : null)
  return (
    <div className="mine-board">
      {Array.from({ length: 25 }, (_, cell) => {
        const safe = round?.safe?.includes(cell)
        const bomb = !s.pending && s.last?.game === 'mines' && s.last.mines?.includes(cell)
        return (
          <button
            key={cell}
            disabled={busy || !s.pending || safe}
            aria-label={'Casilla ' + (cell + 1) + (safe ? ' · gema' : bomb ? ' · mina' : '')}
            onClick={() => send({ op: 'reveal', cell })}
          >
            {safe ? <SymbolArt id={3} /> : bomb ? <span>✹</span> : '✦'}
          </button>
        )
      })}
    </div>
  )
}
