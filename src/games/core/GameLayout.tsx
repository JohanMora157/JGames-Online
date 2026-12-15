import { useRef, useState, type ReactNode } from 'react'


export function readGameVolume() {
  const saved = Number(localStorage.getItem('jgames-volume') ?? 80)
  return Number.isFinite(saved) ? Math.max(0, Math.min(100, saved)) : 80
}

export function isInteractiveControl(target: EventTarget | null) {
  return target instanceof HTMLElement && !!target.closest('button, input, select, textarea, a')
}

export function GameLayout({ board, panel, controls, mode, ranked, sound, touch }: {
  board: ReactNode
  panel: ReactNode
  controls: ReactNode
  mode: string
  ranked?: boolean
  sound?: boolean
  touch?: ReactNode
}) {
  const stage = useRef<HTMLDivElement>(null)
  const [error, setError] = useState(false)
  const [volume, setVolume] = useState(readGameVolume)

  async function fullscreen() {
    try {
      await stage.current?.requestFullscreen()
      setError(false)
    } catch {
      setError(true)
    }
  }

  return <div className="game-layout">
    <div ref={stage} className="game-stage">
      {board}
      {touch && <div className="game-touch">{touch}</div>}
    </div>
    <aside className="game-console" aria-label="Panel de partida">
      <div className="game-console-top"><strong>{mode}</strong>
        {document.fullscreenEnabled && <button type="button" className="fullscreen-button" onClick={() => void fullscreen()} aria-label="Pantalla completa" title="Pantalla completa">⛶</button>}
      </div>
      {error && <p>Pantalla completa no disponible en este navegador.</p>}
      {panel}
      {sound && <label className="game-volume">Volumen
        <input type="range" min={0} max={100} step={5} value={volume} onChange={event => {
          const next = Number(event.target.value)
          localStorage.setItem('jgames-volume', String(next))
          setVolume(next)
        }} />
        <span aria-hidden="true">{volume}%</span>
      </label>}
      <dl className="game-controls-guide">{controls}</dl>
      {ranked && <a href="/leaderboards">Ver clasificación ↗</a>}
    </aside>
  </div>
}

export function ControlHint({ keys, children }: { keys: string[]; children: ReactNode }) {
  return <div><dt>{keys.map(key => <kbd key={key}>{key}</kbd>)}</dt><dd>{children}</dd></div>
}
