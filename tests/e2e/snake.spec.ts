import { expect, test } from '@playwright/test'
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
test('local Snake starts, pauses, ends, restarts and leaves the game', async ({ page }) => {
  await page.goto('/games/snake')
  await expect(page.locator('canvas')).toHaveCount(1)
  await page.getByRole('button', { name: 'Jugar', exact: true }).tap()
  await page.getByRole('button', { name: 'Pausar' }).tap()
  await expect(page.getByRole('status')).toHaveText('En pausa')
  await page.getByRole('button', { name: 'Continuar' }).tap()
  await page.getByRole('button', { name: 'Arriba' }).tap()
  await expect(page.getByRole('status')).toHaveText('Fin de la partida', { timeout: 7000 })
  await page.getByRole('button', { name: 'Reiniciar' }).tap()
  await expect(page.getByRole('status')).toHaveText('En partida')
  await page.getByRole('link', { name: '← Juegos' }).tap()
  await expect(page.locator('canvas')).toHaveCount(0)
})

test('disposing Snake on twenty route changes leaves no duplicate canvas or page error', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('/')
  for (let attempt = 0; attempt < 20; attempt++) {
    await page.getByRole('link', { name: /Snake clásico/ }).click()
    await expect(page.locator('canvas')).toHaveCount(1)
    await page.getByRole('link', { name: '← Juegos' }).click()
    await expect(page.locator('canvas')).toHaveCount(0)
  }
  expect(errors).toEqual([])
})
