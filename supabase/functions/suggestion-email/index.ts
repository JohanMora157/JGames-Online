import { timingSafeEqual } from 'node:crypto'
import { createClient } from 'npm:@supabase/supabase-js@2.120.0'

const encoder = new TextEncoder()

Deno.serve(async request => {
  if (request.method !== 'POST') return new Response(null, { status: 405 })
  const token = Deno.env.get('SUGGESTION_EMAIL_WORKER_TOKEN')
  if (!token || token.length < 32) return new Response(null, { status: 503 })
  const provided = request.headers.get('X-Suggestion-Worker-Token')
  if (!provided || provided.length !== token.length) return new Response(null, { status: 401 })
  const expected = encoder.encode(token)
  const supplied = encoder.encode(provided)
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return new Response(null, { status: 401 })
  }

  const apiKey = Deno.env.get('RESEND_API_KEY')?.trim()
  const recipient = Deno.env.get('SUGGESTION_EMAIL_TO')
  const sender = Deno.env.get('SUGGESTION_EMAIL_FROM')
  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!apiKey || !recipient || !sender || !url || !serviceKey) return new Response(null, { status: 503 })
  if (!/^re_[A-Za-z0-9_-]+$/.test(apiKey)) return Response.json({ failure: 'invalid_resend_key_format' }, { status: 503 })

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const batch = await supabase.rpc('claim_suggestion_emails').abortSignal(AbortSignal.timeout(8000))
  if (batch.error || !Array.isArray(batch.data)) return new Response(null, { status: 503 })

  let sent = 0
  let failure: number | string | undefined
  for (const suggestion of batch.data as { id: string; message: string }[]) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + apiKey,
          'Content-Type': 'application/json',
          'Idempotency-Key': 'jgames-suggestion-' + suggestion.id,
        },
        body: JSON.stringify({
          from: sender,
          to: [recipient],
          subject: 'Nueva sugerencia para JGames Online',
          text: suggestion.message,
        }),
        signal: AbortSignal.timeout(10000),
      })
      await response.body?.cancel().catch(() => {})
      if (!response.ok) {
        failure = response.status
        if (response.status === 429) break
        continue
      }
      const marked = await supabase.rpc('mark_suggestion_email_sent', { p_id: suggestion.id })
        .abortSignal(AbortSignal.timeout(3000))
      if (!marked.error) sent++
      else failure = 'confirmation_failed'
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      failure = error instanceof Error && error.name === 'TimeoutError' ? 'resend_timeout'
        : /dns|resolve/i.test(message) ? 'resend_dns_failed'
        : /tls|certificate/i.test(message) ? 'resend_tls_failed'
        : /header|bytestring/i.test(message) ? 'invalid_resend_headers'
        : 'request_failed'
    }
  }

  return Response.json({ claimed: batch.data.length, sent, failure }, { status: sent === batch.data.length ? 200 : 503 })
})
