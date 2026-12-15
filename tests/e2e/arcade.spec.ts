import { expect, test } from '@playwright/test'
for (const [slug, expected] of [['pong', 'Primero en llegar a 7'], ['tank-battle', 'Combate en curso'], ['snake-arena', 'En la arena'], ['space-war', 'Misión en curso']]) {
  test(`${slug} starts, pauses, resets and exits on mobile`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/games/' + slug)
    await page.getByRole('button', { name: 'Jugar', exact: true }).click()
    await expect(page.locator('canvas')).toHaveCount(1)
    await expect(page.getByRole('status')).toHaveText(expected)
    await page.getByRole('button', { name: 'Pausar' }).click()
    await expect(page.getByRole('status')).toHaveText('En pausa')
    await page.getByRole('button', { name: 'Reiniciar' }).click()
    await expect(page.getByRole('status')).toHaveText(expected)
    await page.getByRole('link', { name: '← Juegos' }).click()
    await expect(page.locator('canvas')).toHaveCount(0)
  })
}

test('Space War keeps mobile firing and steering together on the first screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/games/space-war')
  const fire = page.getByRole('button', { name: 'Disparar', exact: true })
  await expect(fire).toBeInViewport()
  await expect(page.getByLabel('Sector de Space War')).toBeInViewport()
})
