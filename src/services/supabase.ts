import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
export const supabase = url && key ? createClient(url, key) : null

let pendingSession: Promise<string> | undefined

export function guestToken(): Promise<string> {
  if (!pendingSession) {
    const acquire = async () => {
      if (!supabase) throw new Error('Servicio no configurado')
      const current = await supabase.auth.getSession()
      if (current.error) throw current.error
      if (current.data.session) return current.data.session.access_token
      const next = await supabase.auth.signInAnonymously()
      if (next.error || !next.data.session) throw new Error('Sesión de invitado no disponible')
      return next.data.session.access_token
    }
    pendingSession = (navigator.locks ? navigator.locks.request('jgames-guest', acquire) : acquire()).finally(() => { pendingSession = undefined })
  }
  return pendingSession
}
