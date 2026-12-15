import { timingSafeEqual } from 'node:crypto'
import { createClient } from 'npm:@supabase/supabase-js@2.120.0'

const encoder = new TextEncoder()

Deno.serve(async request => {
  if (request.method !== 'POST') return new Response(null, { status: 405 })
  const token = Deno.env.get('SUGGESTION_EMAIL_WORKER_TOKEN')
  const provided = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  if (!token || token.length < 32 || !provided) return new Response(null, { status: 401 })
  const expected = encoder.encode(token)
  const supplied = encoder.encode(provided)
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    return new Response(null, { status: 401 })
  }

  const apiKey = Deno.env.get('RESEND_API_KEY')
  const recipient = Deno.env.get('SUGGESTION_EMAIL_TO')
  const sender = Deno.env.get('SUGGESTION_EMAIL_FROM')
  const url = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!apiKey || !recipient || !sender || !url || !serviceKey) return new Response(null, { status: 503 })

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const batch = await supabase.rpc('claim_suggestion_emails').abortSignal(AbortSignal.timeout(8000))
  if (batch.error || !Array.isArray(batch.data)) return new Response(null, { status: 503 })

  let sent = 0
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
        signal: AbortSignal.timeout(6000),
      })
      await response.body?.cancel()
      if (response.status === 429) break
      if (!response.ok) continue
      const marked = await supabase.rpc('mark_suggestion_email_sent', { p_id: suggestion.id })
        .abortSignal(AbortSignal.timeout(5000))
      if (!marked.error) sent++
    } catch {
      // The row becomes available for retry after its lease expires.
    }
  }

  return Response.json({ claimed: batch.data.length, sent }, { status: sent === batch.data.length ? 200 : 503 })
})
