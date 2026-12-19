import type { CSSProperties } from 'react'

export function Cards({ values, hidden = false }: { values: number[]; hidden?: boolean }) {
  return (
    <div className="playing-cards">
      {values.map((v, i) => {
        const rank = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'][v % 13]
        const suit = Math.floor(v / 13)
        const mark = ['♠', '♥', '♦', '♣'][suit]
        return (
          <div
            className="playing-card"
            key={v}
            style={
              {
                '--delay': i * 70 + 'ms',
                color: [1, 2].includes(suit) ? '#ad2236' : '#162833',
              } as CSSProperties
            }
            aria-label={rank + ' de ' + ['picas', 'corazones', 'diamantes', 'tréboles'][suit]}
            role="img"
          >
            <b>{rank}</b>
            <span>{mark}</span>
            <b>{rank}</b>
          </div>
        )
      })}
      {hidden && <div className="playing-card back" aria-label="Carta oculta" role="img" />}
    </div>
  )
}

export function points(cards: number[]) {
  const sum = cards.reduce((n, v) => n + Math.min(10, 1 + (v % 13)), 0)
  return sum <= 11 && cards.some((v) => v % 13 === 0) ? sum + 10 : sum
}
