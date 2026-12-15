import { useEffect, useRef, useState } from 'react'
import { guestToken, supabase } from '../../services/supabase'
import type { SnakeTurn } from '../../games/snake/rules'
import type { TrafficTurn } from '../../../supabase/functions/_shared/traffic'

import type { TankTurn } from '../../../supabase/functions/_shared/tanks'
import type { SpaceTurn } from '../../../supabase/functions/_shared/space'

import { invalidateBoard, readBoard, type BoardId } from './readBoard'

type RankResponse = { status: string; ticket?: string; seed?: number }
type Status = 'idle' | 'checking' | 'eligible' | 'saving' | 'saved' | 'not_eligible' | 'unavailable' | 'unranked' | 'no_score'

async function request(body: Record<string, unknown>, signal?: AbortSignal): Promise<RankResponse> {
  if (!supabase) throw new Error('Ranking no disponible')
  const token = await guestToken()
  signal?.throwIfAborted()
  const response = await supabase.functions.invoke<RankResponse>('rank', {
    body,
    headers: { Authorization: 'Bearer ' + token },
    signal,
  })
  if (response.error || !response.data) throw new Error('Ranking no disponible')
  return response.data
}

export function useRanking(board: BoardId) {
  const [status, setStatus] = useState<Status>('idle')
  const [starting, setStarting] = useState(false)
  const [nickname, setNickname] = useState('')
  const generation = useRef(0)
  const run = useRef<{ ticket: string; inputs: (SnakeTurn | TrafficTurn | SpaceTurn | TankTurn)[] } | null>(null)
  const candidate = useRef<string | null>(null)

  useEffect(() => () => { generation.current++ }, [])

  async function start() {
    const token = ++generation.current
    run.current = null
    candidate.current = null
    setStatus('idle')
    setNickname('')
    setStarting(true)
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      const ticket = supabase && await Promise.race([
        request({ action: 'start', board }, controller.signal).catch(() => null),
        new Promise<null>(resolve => {
          timer = setTimeout(() => { controller.abort(); resolve(null) }, 5000)
        }),
      ])
      if (generation.current !== token) return
      if (ticket?.ticket && typeof ticket.seed === 'number') {
        run.current = { ticket: ticket.ticket, inputs: [] }
        return ticket.seed
      }
      return crypto.getRandomValues(new Uint32Array(1))[0]
    } finally {
      clearTimeout(timer)
      if (generation.current === token) setStarting(false)
    }
  }

  function log(turn: SnakeTurn | TrafficTurn | SpaceTurn | TankTurn) {
    run.current?.inputs.push(turn)
  }

  async function finish(score: number, tick: number) {
    const current = run.current
    run.current = null
    if (score <= 0) {
      if (supabase) setStatus('no_score')
      return
    }
    if (!current) { setStatus('unranked'); return }
    const token = generation.current
    setStatus('checking')
    try {
      const scores = await readBoard(board)
      if (token !== generation.current) return
      if (scores.length === 10 && score <= scores[9].score) { setStatus('not_eligible'); return }
      const result = await request({ action: 'qualify', ticket: current.ticket, inputs: current.inputs, tick })
      if (token !== generation.current) return
      candidate.current = result.ticket ?? null
      setStatus(result.status === 'eligible' && result.ticket ? 'eligible' : 'not_eligible')
    } catch {
      if (token === generation.current) setStatus('unavailable')
    }
  }

  async function save() {
    if (!candidate.current || status === 'saving') return
    const token = generation.current
    setStatus('saving')
    try {
      const result = await request({ action: 'submit', ticket: candidate.current, nickname })
      if (token !== generation.current) return
      candidate.current = null
      invalidateBoard(board)
      setStatus(result.status === 'saved' || result.status === 'already_saved' ? 'saved' : 'not_eligible')
    } catch {
      if (token === generation.current) setStatus('unavailable')
    }
  }

  return {
    status, nickname, setNickname, starting, start, log, finish, save,
    omit() { candidate.current = null; setStatus('idle') },
    retry() { if (candidate.current) setStatus('eligible') },
    canRetry: !!candidate.current,
  }
}
