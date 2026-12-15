import { createClient } from 'npm:@supabase/supabase-js@2.120.0'
import { replaySnake, type SnakeTurn } from '../_shared/snake.ts'

import { replayTraffic, type TrafficTurn } from '../_shared/traffic.ts'

import { parseSpaceInput, replaySpace, type SpaceTurn } from '../_shared/space.ts'

import { parseTankTurn, replayTank, type TankTurn } from '../_shared/tanks.ts'

const tankBoard = 'tank-battle:survival:v1'
const boards = ['snake:classic:v1', 'traffic-racer:solo:v1', 'space-war:solo:v1', tankBoard]
const encoder = new TextEncoder()
const decoder = new TextDecoder()
const ttl = 20 * 60_000
type Ticket = {
  run: string; sub: string; board: string; seed: number
  issued: number; expires: number; score?: number; bestStreak?: number
}

function encode(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}
function decode(value: string) {
  return Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0))
}
async function sign(data: Ticket, key: CryptoKey) {
  const payload = encode(encoder.encode(JSON.stringify(data)))
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payload))
  return payload + '.' + encode(new Uint8Array(signature))
}
async function verify(value: unknown, key: CryptoKey, sub: string, now: number): Promise<Ticket | null> {
  if (typeof value !== 'string' || value.length > 1800) return null
  const [payload, signature, extra] = value.split('.')
  if (!payload || !signature || extra !== undefined) return null
  try {
    if (!await crypto.subtle.verify('HMAC', key, decode(signature), encoder.encode(payload))) return null
    const ticket: Ticket = JSON.parse(decoder.decode(decode(payload)))
    return ticket.sub === sub && boards.includes(ticket.board) && ticket.expires >= now && ticket.issued <= now ? ticket : null
  } catch {
    return null
  }
}

Deno.serve(async request => {
  const origin = request.headers.get('origin')
  const allowed = (Deno.env.get('RANK_ALLOWED_ORIGINS') ?? 'http://localhost:5173,http://127.0.0.1:5173').split(',').map(value => value.trim())
  if (origin && !allowed.includes(origin)) return new Response(null, { status: 403 })
  const headers = {
    'Access-Control-Allow-Origin': origin ?? allowed[0],
    'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin',
  }
  const send = (data: object, status = 200) => Response.json(data, { status, headers })
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (request.method !== 'POST') return send({ status: 'invalid_method' }, 405)
  try {
    const url = Deno.env.get('SUPABASE_URL')
    const serverKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    const secret = Deno.env.get('RANK_HMAC_SECRET')
    if (!url || !serverKey || !secret || secret.length < 32) return send({ status: 'unavailable' }, 503)
    const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/i)?.[1]
    if (!token) return send({ status: 'unauthorized' }, 401)
    const client = createClient(url, serverKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data, error } = await client.auth.getUser(token)
    if (error || !data.user) return send({ status: 'unauthorized' }, 401)
    const raw = await request.text()
    if (raw.length > 128_000) return send({ status: 'too_large' }, 413)
    let body
    try { body = JSON.parse(raw) } catch { return send({ status: 'invalid_request' }, 400) }
    if (!body || !['start', 'qualify', 'submit'].includes(body.action)) return send({ status: 'invalid_request' }, 400)
    const rate = await client.rpc('take_rank_quota', { p_user: data.user.id, p_action: body.action })
    if (rate.error) return send({ status: 'unavailable' }, 503)
    if (!rate.data) return send({ status: 'rate_limited' }, 429)
    const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
    const now = Date.now()
    if (body.action === 'start') {
      if (!boards.includes(body.board)) return send({ status: 'invalid_board' }, 400)
      const ticket = { board: body.board, run: crypto.randomUUID(), sub: data.user.id, seed: crypto.getRandomValues(new Uint32Array(1))[0], issued: now, expires: now + ttl }
      return send({ status: 'started', ticket: await sign(ticket, key), seed: ticket.seed })
    }
    const ticket = await verify(body.ticket, key, data.user.id, now)
    if (!ticket) return send({ status: 'invalid_ticket' }, 400)
    if (body.action === 'qualify') {
      const tank = ticket.board === tankBoard
      const snake = ticket.board === 'snake:classic:v1'
      const space = ticket.board === 'space-war:solo:v1'
      if (ticket.score !== undefined || !Number.isSafeInteger(body.tick) || !Array.isArray(body.inputs) ||
          body.inputs.length > 4096 || !body.inputs.every((input: (SnakeTurn | TrafficTurn | SpaceTurn | TankTurn) | null) =>
            input && Number.isInteger(input.tick) && (tank ? parseTankTurn(input) !== null : space ? parseSpaceInput(input) !== null : snake
              ? 'direction' in input && ['up','down','left','right'].includes(input.direction)
              : 'deltaLane' in input && (input.deltaLane === -1 || input.deltaLane === 1)))) {
        return send({ status: 'invalid_replay' }, 400)
      }
      const result = tank ? replayTank(body.inputs, body.tick) : space ? replaySpace(ticket.seed, body.inputs, body.tick) : snake ? replaySnake(ticket.seed, body.inputs, body.tick) : replayTraffic(ticket.seed, body.inputs, body.tick)
      if (!result || now - ticket.issued + 250 < result.minimumDurationMs) return send({ status: 'invalid_replay' }, 400)
      const ranking = await client.rpc('read_top_scores', { p_board: ticket.board })
      if (ranking.error) return send({ status: 'unavailable' }, 503)
      if (result.score <= 0 || (ranking.data.length === 10 && result.score <= ranking.data[9].score)) return send({ status: 'not_eligible' })
      const bestStreak = 'bestStreak' in result && typeof result.bestStreak === 'number' ? result.bestStreak : undefined
      return send({ status: 'eligible', ticket: await sign({ ...ticket, score: result.score, bestStreak, expires: Math.min(ticket.expires, now + 300_000) }, key) })
    }
    const nickname = typeof body.nickname === 'string' ? body.nickname.trim().normalize('NFC') : ''
    if (!ticket.score || !/^[\p{L}\p{N}_ -]{1,24}$/u.test(nickname)) return send({ status: 'invalid_record' }, 400)
    const record = { p_run: ticket.run, p_nickname: nickname, p_score: ticket.score }
    const saved = ticket.board === tankBoard
      ? await client.rpc('insert_tank_score', { ...record, p_best_streak: ticket.bestStreak })
      : await client.rpc('insert_top_score', { ...record, p_board: ticket.board })
    if (saved.error) return send({ status: 'unavailable' }, 503)
    return send({ status: saved.data })
  } catch {
    return send({ status: 'unavailable' }, 503)
  }
})
