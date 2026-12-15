export type MatchLink = {
  host: boolean
  me: string
  players: readonly string[]
  send: (payload: unknown, reliable?: boolean) => void
  subscribe: (callback: (payload: unknown, peer: string) => void) => () => void
}

export type MatchProps = { online?: MatchLink; onEnd?: () => void }
