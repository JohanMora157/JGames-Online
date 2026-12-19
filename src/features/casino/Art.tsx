import type { CSSProperties } from 'react'

const symbols = [
  'M12 77Q0 18 91 8Q89 97 19 82L70 29Z',
  'M74 9A44 44 0 1 0 91 70A38 38 0 0 1 74 9Z',
  'M50 2L62 22L84 15L79 38L99 50L79 62L84 85L62 78L50 98L38 78L16 85L21 62L1 50L21 38L16 15L38 22Z',
  'M7 36L26 12H74L93 36L50 91ZM7 36H93M26 12L50 91L74 12',
  'M50 4L63 35L97 38L71 60L79 94L50 75L21 94L29 60L3 38L37 35Z',
  'M9 26L32 49L50 10L68 49L91 26L80 81H20ZM18 68H82',
]
const names = ['Hoja', 'Luna', 'Sol', 'Gema', 'Estrella', 'Corona']
export function SymbolArt({ id }: { id: number }) {
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label={names[id]}>
      <path
        d={symbols[id]}
        stroke="#fff0bc"
        strokeWidth="3"
        fill={['#149152', '#9a89cc', '#f7a31e', '#0099aa', '#d95350', '#d89b26'][id]}
      />
    </svg>
  )
}
export function Reels({ faces }: { faces: number[] }) {
  return (
    <div className="reels">
      {faces.map((v, i) => (
        <div key={i}>
          <div style={{ animationDuration: 0.65 + i * 0.24 + 's' }}>
            {[5, 4, 3, 2, 1, 0, 5, 4, 3, 2, 1, 0, 5].map((offset, j) => (
              <div key={j} aria-hidden={j !== 11}>
                <SymbolArt id={(v + offset) % 6} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
export function Plinko({ steps }: { steps: number[] }) {
  let x = 180
  const points = ['180,20']
  steps.forEach((right, i) => {
    const dx = right ? 18 : -18
    points.push(x + dx / 2 + ',' + (14 + i * 30), (x += dx) + ',' + (50 + i * 30))
  })
  return (
    <svg className="plinko" viewBox="0 0 360 310">
      {Array.from({ length: 8 }, (_, i) =>
        Array.from({ length: i + 1 }, (_, j) => (
          <circle key={j} cx={180 - 18 * i + 36 * j} cy={30 + i * 30} r="4" fill="#fbe5a4" />
        )),
      )}
      {[14, 2, 1.5, 0.75, 0.4, 0.75, 1.5, 2, 14].map((n, i) => (
        <g key={i}>
          <rect
            x={20 + i * 36}
            y="271"
            width="32"
            height="26"
            rx="5"
            fill={x === 36 + i * 36 && steps.length ? '#e8c678' : '#b2c8be'}
          />
          <text x={36 + i * 36} y="288" textAnchor="middle" fontSize="12">
            {n}
          </text>
        </g>
      ))}
      {steps.length > 0 && (
        <>
          <polyline points={points.join(' ')} stroke="#ffefb080" fill="none" />
          <circle
            r="7"
            fill="#ffb53a"
            stroke="#fff"
            style={{ '--path': 'path("M' + points.join(' L') + '")' } as CSSProperties}
          />
        </>
      )}
    </svg>
  )
}
