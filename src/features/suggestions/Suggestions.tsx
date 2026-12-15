import { useRef, useState, type FormEvent } from 'react'
import { guestToken, supabase } from '../../services/supabase'

const minLength = 10
const maxLength = 1500

export default function Suggestions() {
  const [message, setMessage] = useState('')
  const [status, setStatus] = useState<'idle' | 'sending' | 'saved' | 'limited' | 'unavailable' | 'error'>('idle')
  const submission = useRef<{ id: string; message: string } | null>(null)
  const sending = useRef(false)

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cleanMessage = message.trim()
    if (!supabase || sending.current || cleanMessage.length < minLength || cleanMessage.length > maxLength) return
    if (submission.current?.message !== cleanMessage) submission.current = { id: crypto.randomUUID(), message: cleanMessage }
    sending.current = true
    setStatus('sending')
    try {
      await guestToken()
      const result = await supabase.rpc('submit_suggestion', { p_id: submission.current.id, p_message: cleanMessage })
        .abortSignal(AbortSignal.timeout(10000))
      if (result.error?.code === 'PGRST202') { setStatus('unavailable'); return }
      if (result.error) throw result.error
      if (result.data === 'limited') { setStatus('limited'); return }
      if (result.data !== 'saved') throw new Error('Unexpected suggestion response')
      submission.current = null
      setMessage('')
      setStatus('saved')
    } catch {
      setStatus('error')
    } finally {
      sending.current = false
    }
  }

  return <section className="intro">
    <h1>Sugerencias<span>.</span></h1>
    <p>Cuéntanos qué mejorarías o qué juego te gustaría ver.</p>
    {supabase ? <form className="suggestion-form score-board" onSubmit={send}>
      <label htmlFor="suggestion-message">Tu sugerencia</label>
      <textarea id="suggestion-message" rows={6} required minLength={minLength} maxLength={maxLength} value={message}
        readOnly={status === 'sending'} aria-describedby="suggestion-length"
        onChange={event => { setMessage(event.target.value); setStatus('idle') }} />
      <small id="suggestion-length">{message.length} / {maxLength} caracteres · mínimo {minLength}</small>
      <button disabled={status === 'sending' || message.trim().length < minLength}>
        {status === 'sending' ? 'Enviando…' : 'Enviar sugerencia'}
      </button>
      {status === 'saved' && <p role="status">Gracias, recibimos tu sugerencia.</p>}
      {status === 'limited' && <p role="status">Llegaste al límite de sugerencias de hoy. Vuelve a intentarlo mañana.</p>}
      {status === 'unavailable' && <p role="status">El formulario todavía no está habilitado en el servidor.</p>}
      {status === 'error' && <p role="status">No pudimos confirmar el envío. Puedes volver a intentarlo.</p>}
    </form> : <p role="status">El formulario de sugerencias no está disponible en este momento.</p>}
  </section>
}
