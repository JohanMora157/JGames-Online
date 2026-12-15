import { expect, test } from '@playwright/test'
import type { connectPeer, Signal } from '../../src/multiplayer/peer'
type PeerFactory = typeof connectPeer
type Endpoint = {
  peer: ReturnType<typeof connectPeer>
  signals: Signal[]
  messages: unknown[]
  state: string
}
declare global { interface Window { jgamesPeer?: Endpoint } }

test('two independent browsers exchange game data on a real WebRTC connection', async ({ browser }) => {
  const host = await browser.newPage()
  const guest = await browser.newPage()
  try {
    await Promise.all([host.goto('/'), guest.goto('/')])
    await Promise.all([host, guest].map((page, index) => page.evaluate(async isHost => {
      const path = '/src/multiplayer/peer.ts'
      const { connectPeer } = await import(path) as { connectPeer: PeerFactory }
      const endpoint = { signals: [], messages: [], state: 'connecting' } as unknown as Endpoint
      endpoint.peer = connectPeer({
        host: isHost,
        signal: payload => endpoint.signals.push(payload),
        receive: value => endpoint.messages.push(value),
        status: state => { endpoint.state = state },
      })
      window.jgamesPeer = endpoint
      if (isHost) await endpoint.peer.offer()
    }, index === 0)))
    await expect.poll(async () => {
      const [a, b] = await Promise.all([host, guest].map(page => page.evaluate(() => window.jgamesPeer!.signals.splice(0))))
      await Promise.all([guest.evaluate(signals => signals.forEach(signal => window.jgamesPeer!.peer.signal(signal)), a),
        host.evaluate(signals => signals.forEach(signal => window.jgamesPeer!.peer.signal(signal)), b)])
      return Promise.all([host, guest].map(page => page.evaluate(() => window.jgamesPeer!.state)))
    }, { timeout: 13_000 }).toEqual(['connected', 'connected'])
    expect(await host.evaluate(() => window.jgamesPeer!.peer.send({ type: 'start' }, true))).toBe(true)
    expect(await guest.evaluate(() => window.jgamesPeer!.peer.send({ type: 'input', axis: 1 }))).toBe(true)
    await expect.poll(() => guest.evaluate(() => window.jgamesPeer!.messages)).toEqual([{ type: 'start' }])
    await expect.poll(() => host.evaluate(() => window.jgamesPeer!.messages)).toEqual([{ type: 'input', axis: 1 }])
  } finally { await Promise.all([host.close(), guest.close()]) }
})
