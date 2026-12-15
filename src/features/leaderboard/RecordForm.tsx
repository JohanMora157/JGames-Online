import type { useRanking } from './useRanking'
export function RecordForm({ ranking }: { ranking: ReturnType<typeof useRanking> }) {
  return <>
      {(ranking.status === 'eligible' || ranking.status === 'saving') && <form onSubmit={event => { event.preventDefault(); void ranking.save() }}>
        <label>Nombre para el top 10 <input required maxLength={24} value={ranking.nickname} onChange={event => ranking.setNickname(event.target.value)} /></label>
        <button disabled={ranking.status === 'saving' || !/^[\p{L}\p{N}_ -]{1,24}$/u.test(ranking.nickname.trim().normalize('NFC'))}>Guardar</button>
        <button type="button" disabled={ranking.status === 'saving'} onClick={ranking.omit}>Omitir</button>
      </form>}
      {ranking.status === 'checking' && <p role="status">Comprobando el récord…</p>}
      {ranking.status === 'saved' && <p role="status">Récord guardado.</p>}
      {ranking.status === 'no_score' && <p role="status">Necesitas una puntuación mayor que cero para entrar al top 10.</p>}
      {ranking.status === 'unranked' && <p role="status">El ranking no estuvo disponible al iniciar. Reinicia para intentar una partida clasificatoria.</p>}
      {ranking.status === 'not_eligible' && <p role="status">La puntuación ya no entra en el top 10.</p>}
      {ranking.status === 'unavailable' && <p role="status">No se pudo comprobar o guardar el récord. {ranking.canRetry && <button onClick={ranking.retry}>Reintentar</button>}</p>}
  </>
}
