import { useEffect, useRef } from 'react'
import type { MatchLink } from './match'

type Snapshot<T> = { seq: number; data: T; terminal: boolean }
export function useMatchSync<Input, State, WireState = State>(
  link: MatchLink | undefined, kind: string,
  parseInput: (payload: unknown) => Input | null,
  parseState: (payload: unknown) => State | null,
  revision?: number,
) {
  const inputs = useRef(new Map<string, { seq: number; value: Input; revision: number }>())
  const frames = useRef<Snapshot<State> | null>(null)
  const sequence = useRef(0)
  const heard = useRef(new Set<string>())
  const elapsed = useRef(0)
  const sentEnd = useRef(false)
  useEffect(() => {
    if (!link) return
    return link.subscribe((value, peer) => {
      if (!value || typeof value !== 'object') return
      const data = value as { kind?: unknown; seq?: unknown; terminal?: unknown; step?: unknown; data?: unknown; revision?: unknown }
      if (data.kind !== kind || typeof data.seq !== 'number' || !Number.isSafeInteger(data.seq) || data.seq < 0) return
      if (link.host && data.step === 'input' && data.seq > (inputs.current.get(peer)?.seq ?? -1)) {
        const input = parseInput(data.data)
        if (input !== null) {
          inputs.current.set(peer, { seq: data.seq, value: input, revision: data.revision === 2 ? 2 : 1 })
          heard.current.add(peer)
        }
      } else if (!link.host && data.step === 'state' && data.seq > (frames.current?.seq ?? -1)) {
        const snapshot = parseState(data.data)
        if (snapshot !== null) frames.current = { seq: data.seq, data: snapshot, terminal: data.terminal === true }
      }
    })
  }, [kind, link, parseInput, parseState])
  return {
    frames,
    inputs,
    ready: () => !link || (link.host ? heard.current.size === link.players.length - 1 : frames.current !== null),
    send(delta: number, data: Input | WireState | (() => Input | WireState), terminal = false) {
      if (!link || sentEnd.current) return
      elapsed.current += delta
      if (elapsed.current < 100 && !terminal) return
      elapsed.current = 0
      if (terminal) sentEnd.current = true
      const payload = typeof data === 'function' ? (data as () => Input | WireState)() : data
      link.send({ kind, seq: ++sequence.current, step: link.host ? 'state' : 'input', data: payload, terminal, revision }, terminal)
    },
  }
}

export function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null
}

export function within(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max
}
