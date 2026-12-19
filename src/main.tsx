import { lazy, StrictMode, Suspense, useState, type CSSProperties } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Route, Routes, useParams } from 'react-router-dom'
import { games, loaders } from './games/registry'
import { GameBoundary } from './app/GameBoundary'
import './style.css'

const Casino = import.meta.env.VITE_CASINO === 'true' ? lazy(() => import('./features/casino/Casino')) : null
const RoomPage = lazy(() => import('./features/lobby/Lobby'))
const RoomBrowser = lazy(() => import('./features/lobby/Lobby').then(module => ({ default: module.RoomBrowser })))
const Rankings = lazy(() => import('./features/leaderboard/Rankings'))
const Suggestions = lazy(() => import('./features/suggestions/Suggestions'))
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
    <Suspense fallback={<p role="status">Cargando juego…</p>}>{Game ? <GameBoundary key={game.slug}><Game /></GameBoundary> : <p role="status">Este juego aún está en desarrollo.</p>}</Suspense>
    {game.slug !== 'snake' && (game.slug !== 'space-war' || import.meta.env.VITE_SPACE_BACKEND === 'true') && <Suspense fallback={<p role="status">Cargando salas…</p>}><RoomBrowser game={game.slug} /></Suspense>}
  </section>
}

function App() {
  return <><header><div className="bar"><Link className="brand" to="/"><b aria-hidden="true">✦</b> JGames <span>Online</span></Link><nav aria-label="Principal"><NavLink end to="/">Juegos</NavLink>{Casino && <NavLink to="/casino">Casino</NavLink>}<NavLink to="/leaderboards">Clasificaciones</NavLink><NavLink to="/suggestions">Sugerencias</NavLink></nav></div></header>
    <main><Routes>
      {Casino && <Route path="/casino/*" element={<Suspense fallback={<p>Cargando salón…</p>}><Casino /></Suspense>} />}
      <Route path="/" element={<Catalog />} />
      <Route path="/games/:slug" element={<GamePage />} />
      <Route path="/leaderboards" element={<Suspense fallback={<p role="status">Cargando clasificaciones…</p>}><Rankings /></Suspense>} />
      <Route path="/suggestions" element={<Suspense fallback={<p role="status">Cargando formulario…</p>}><Suggestions /></Suspense>} />
      <Route path="/room/:code" element={<Suspense fallback={<p role="status">Cargando sala…</p>}><RoomPage /></Suspense>} />
      <Route path="*" element={<Missing />} />
    </Routes></main>
    <footer>JGames Online</footer></>
}

const root = createRoot(document.getElementById('root')!)
import.meta.hot?.dispose(() => root.unmount())
root.render(<StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>)
