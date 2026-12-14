import { lazy, StrictMode, Suspense, useState, type CSSProperties } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Route, Routes, useParams } from 'react-router-dom'
import { games, loaders } from './games/registry'
import './style.css'

const playable = Object.fromEntries(Object.entries(loaders).map(([slug, load]) => [slug, lazy(load)]))
const filters = ['Todos', 'Individual', 'Online'] as const

function Catalog() {
  const [filter, setFilter] = useState<(typeof filters)[number]>('Todos')
  const visible = games.filter(game => filter === 'Todos' || game.modes.some(mode => mode === filter))
  return <>
    <section className="intro"><h1>Elige tu juego<span>.</span></h1><p>Clásicos de arcade para jugar a solas o con amigos.</p></section>
    <div className="filters" aria-label="Filtrar juegos">{filters.map(mode => <button key={mode} aria-pressed={mode === filter} onClick={() => setFilter(mode)}>{mode}</button>)}</div>
    <div className="catalog">{visible.map(game => <Link className="card" key={game.slug} to={'/games/' + game.slug} style={{ '--game': game.color } as CSSProperties}>
      <img src={'/covers/' + game.slug + '.svg'} alt="" width="640" height="360" loading="lazy" />
      <div className="card-body"><div><h2>{game.title}</h2><span aria-hidden="true">↗</span></div><p>{game.description}</p><small>{game.modes.join(' · ')}</small></div>
    </Link>)}</div>
  </>
}

function Missing() {
  return <section className="intro"><h1>Página no encontrada</h1><Link to="/">Volver a juegos</Link></section>
}

function GamePage() {
  const { slug } = useParams()
  const game = games.find(item => item.slug === slug)
  if (!game) return <Missing />
  const Game = playable[game.slug]
  return <section className="game"><Link to="/">← Juegos</Link><h1>{game.title}</h1>
    <Suspense fallback={<p role="status">Cargando juego…</p>}>{Game ? <Game /> : <p role="status">Este juego aún está en desarrollo.</p>}</Suspense>
  </section>
}

function App() {
  return <><header><div className="bar"><Link className="brand" to="/"><b aria-hidden="true">✦</b> JGames <span>Online</span></Link><nav aria-label="Principal"><NavLink end to="/">Juegos</NavLink><NavLink to="/leaderboards">Clasificaciones</NavLink></nav></div></header>
    <main><Routes>
      <Route path="/" element={<Catalog />} />
      <Route path="/games/:slug" element={<GamePage />} />
      <Route path="/leaderboards" element={<section className="intro"><h1>Clasificaciones</h1><p>Los récords de Snake clásico y Traffic Racer estarán disponibles cuando se habilite el servicio.</p></section>} />
      <Route path="/room/:code" element={<section className="intro"><h1>Sala</h1><p>Las salas todavía no están disponibles.</p><Link to="/">Volver a juegos</Link></section>} />
      <Route path="*" element={<Missing />} />
    </Routes></main>
    <footer>JGames Online</footer></>
}

createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>)
