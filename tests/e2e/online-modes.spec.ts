import { expect, test } from '@playwright/test'
import type {} from './support/match'

for (const game of ['pong', 'tank', 'traffic', 'arena', 'space']) {
  test(`${game} exchanges inputs and snapshots between two online game clients`, async ({ browser }) => {
    const host = await browser.newPage()
    const guest = await browser.newPage()
    try {
      const route = '/tests/e2e/support/match.html?game=' + game
      await Promise.all([host.goto(route + '&side=host'), guest.goto(route + '&side=guest')])
      await expect.poll(async () => {
        const [a, b] = await Promise.all([host, guest].map(page => page.evaluate(() => window.jgamesMatch.pullSignals())))
        await Promise.all([guest.evaluate(signals => window.jgamesMatch.pushSignals(signals), a),
          host.evaluate(signals => window.jgamesMatch.pushSignals(signals), b)])
        return Promise.all([host, guest].map(page => page.evaluate(() => window.jgamesMatch.state())))
      }, { timeout: 13_000 }).toEqual(['connected', 'connected'])
      await expect(guest.locator('canvas')).toHaveCount(1)
      await expect.poll(() => host.evaluate(() => window.jgamesMatch.frames())).toBeGreaterThan(2)
      await expect.poll(() => guest.evaluate(() => window.jgamesMatch.frames())).toBeGreaterThan(2)
      if (game === 'space') {
        await expect(host.getByText(/Oleada 1/)).toBeVisible()
        await expect(guest.getByText(/Oleada 1/)).toBeVisible()
      }
    } finally { await Promise.all([host.close(), guest.close()]) }
  })
}
