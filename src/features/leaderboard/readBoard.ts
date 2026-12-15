import { supabase } from '../../services/supabase'

export type Entry = { rank: number; nickname: string; score: number; best_streak?: number }
export type BoardId = 'snake:classic:v1' | 'traffic-racer:solo:v1' | 'space-war:solo:v1' | 'tank-battle:survival:v1'
const cache = new Map<BoardId, { updated: number; entries: Entry[] }>()

export async function readBoard(board: BoardId, signal?: AbortSignal) {
  const current = cache.get(board)
  if (current && Date.now() - current.updated < 30_000) return current.entries
  if (!supabase) throw new Error('Servicio no configurado')
  const query = board === 'tank-battle:survival:v1' ? supabase.rpc('read_tank_scores') : supabase.rpc('read_top_scores', { p_board: board })
  const result = await (signal ? query.abortSignal(signal) : query)
  if (result.error || !Array.isArray(result.data)) throw new Error('Ranking no disponible')
  const entries: Entry[] = result.data
  cache.set(board, { updated: Date.now(), entries })
  return entries
}

export function invalidateBoard(board: BoardId) { cache.delete(board) }
