import { guestToken, supabase } from '../../services/supabase'
export type MultiplayerGame = 'pong' | 'traffic-racer' | 'tank-battle' | 'snake-arena' | 'space-war'
export type Member = { peer: string; alias: string; seat: number; ready: boolean }
export type Room = {
  id: string; code: string; game: MultiplayerGame; visibility: 'public' | 'private'
  status: 'waiting' | 'playing' | 'closed'; epoch: number; capacity: number
  me: string; host: string; members: Member[]; roster?: Member[]
}
export type PublicRoom = { code: string; game: MultiplayerGame; capacity: number; players: number }
export async function listRooms(game: MultiplayerGame): Promise<PublicRoom[]> {
  if (!supabase) throw new Error('UNAVAILABLE')
  const { data, error } = await supabase.rpc('list_public_rooms', { p_game: game })
  if (error) throw new Error(error.message)
  return data
}
export async function lobby(action: string, options: { game?: MultiplayerGame; code?: string; visibility?: 'public' | 'private'; alias?: string; ready?: boolean }): Promise<Room | null> {
  if (!supabase) throw new Error('UNAVAILABLE')
  await guestToken()
  const { data, error } = await supabase.rpc('room_lobby', {
    p_action: action, p_game: options.game ?? null, p_code: options.code ?? null,
    p_visibility: options.visibility ?? 'public', p_alias: options.alias ?? null, p_ready: options.ready ?? null,
  })
  if (error || data?.error) throw new Error(error?.message ?? data.error)
  return data
}
export function roomError(error: unknown) {
  const message = error instanceof Error ? error.message : ''
  return ({
    ACTIVE_ROOM: 'Ya estás en otra sala activa.',
    ROOM_FULL: 'La sala está llena.',
    ROOM_UNAVAILABLE: 'La sala no existe, expiró o ya inició.',
    RATE_LIMIT: 'Demasiados intentos. Espera un minuto y vuelve a intentar.',
    NOT_READY: 'Se necesitan al menos dos jugadores listos.',
  } as Record<string, string>)[message] ?? 'El servicio de salas no está disponible. Puedes seguir jugando en local.'
}

export async function activeRoom(): Promise<Room | null> {
  if (!supabase) return null
  const { data, error } = await supabase.rpc('find_my_active_room')
  return error ? null : data
}
