import { useRef, useState, type ReactNode } from 'react'


export function GameLayout({ board, panel, controls, mode, ranked }: {
  board: ReactNode
  panel: ReactNode
  controls: ReactNode
  mode: string
  ranked?: boolean
}) {
  const stage = useRef<HTMLDivElement>(null)
  const [error, setError] = useState(false)

  async function fullscreen() {
    try {
      await stage.current?.requestFullscreen()
      setError(false)
    } catch {
      setError(true)
    }
  }

  return <div className="game-layout">
    <div ref={stage} className="game-stage">{board}</div>
    <aside className="game-console" aria-label="Panel de partida">
      <div className="game-console-top"><strong>{mode}</strong>
        {document.fullscreenEnabled && <button type="button" className="fullscreen-button" onClick={() => void fullscreen()} aria-label="Pantalla completa" title="Pantalla completa">⛶</button>}
      </div>
      {error && <p>Pantalla completa no disponible en este navegador.</p>}
      {panel}
      <dl className="game-controls-guide">{controls}</dl>
      {ranked && <a href="/leaderboards">Ver clasificación ↗</a>}
    </aside>
  </div>
}

export function ControlHint({ keys, children }: { keys: string[]; children: ReactNode }) {
  return <div><dt>{keys.map(key => <kbd key={key}>{key}</kbd>)}</dt><dd>{children}</dd></div>
}
