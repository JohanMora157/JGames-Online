import { guestToken, supabase } from '../../services/supabase'

export type Hand = { cards: number[]; amount: number }
export type Result = {
  cards?: number[]
  hands?: Hand[]
  dealer?: number[]
  bets?: Record<string, number>
  number?: number
  safe?: number[]
  mines?: number[]
  game: string
  amount: number
  gross: number
  net: number
  position: number | null
  faces: number[]
  choice: string
}
export type Table = {
  code: string
  visibility: string
  game: string
  rev: number
  phase: string
  topic: string
  due: string | null
  result: {
    board?: number[]
    button?: number
    small?: number
    big?: number
    shown?: Record<number, number[]>
    pot: number
    prizes?: number[]
    price: number
    raise: boolean
    call: number
    min: number
    max: number
    turn?: number
    dealer?: number[]
    number?: number
  } | null
  players: { nick: string; seat: number; ready: boolean; fold?: boolean; bet?: number; stack: number }[]
}
export type Session = {
  stack: number
  wager: { cards?: number[]; hands?: Hand[]; index?: number } | null
  seat: number
  closing: string | null
  table: Table | null
  reserved: number
  pending: { count: number; safe: number[]; cash: number } | null
  id: string
  nick: string
  balance: number
  rev: number
  started: string
  expires: string
  ended: string | null
  reason: string
  peak: number
  best: number
  best_game: string
  rounds: number
  wins: number
  losses: number
  position: number | null
  last: Result | null
}
export type Snapshot = { now: string; session: Session | null; ticket: string; error: string | null }
export type Command = Record<string, unknown>
export const money = (n: number) => new Intl.NumberFormat('es-CO').format(n)
export const choices = { low: 'Bajo · 2–6', seven: 'Siete', high: 'Alto · 8–12' }
export const boards: Record<string, string> = {
  general: 'General',
  dice: 'Dados',
  slots: 'Tragamonedas',
  plinko: 'Plinko',
  mines: 'Minas',
  roulette: 'Ruleta',
  blackjack: 'Blackjack',
  poker: 'Póker',
}
export async function command(cmd: Command): Promise<Snapshot> {
  if (!supabase) throw Error('Sin configuración')
  const { data, error } = await supabase
    .rpc('casino_command', { cmd })
    .abortSignal(AbortSignal.timeout(12000))
  if (error || !data) throw Error('Sin respuesta')
  return data
}
export async function begin(nick: string) {
  await guestToken()
  const state = await command({})
  if (state.session && !state.session.ended) return state
  return command({ op: 'start', ticket: state.ticket, nick, key: crypto.randomUUID() })
}
export const messages: Record<string, string> = {
  INVALID_CODE: 'Código inválido o mesa cerrada.',
  TABLE_FULL: 'Mesa llena.',
  ROUND_PENDING: 'Termina la ronda pendiente.',
  NO_QUORUM: 'Falta otra persona.',
  INVALID_NICK: 'Usa entre 1 y 24 letras, números, espacios, guiones o guiones bajos.',
  STALE_REVISION: 'La sesión cambió. Comprueba el saldo antes de continuar.',
  RATE_LIMITED: 'Demasiadas solicitudes. Espera un minuto y sincroniza.',
  SESSION_EXPIRED: 'La sesión terminó.',
  DISABLED: 'Temporalmente fuera de servicio.',
  INSUFFICIENT_BALANCE: 'Saldo insuficiente.',
}
