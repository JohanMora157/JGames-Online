import { expect, test } from '@playwright/test'
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true })
test('Traffic Racer accepts touch controls and releases its canvas on exit', async ({ page }) => {
  await page.goto('/games/traffic-racer')
  await page.getByRole('button', { name: 'Jugar', exact: true }).tap()
  await expect(page.getByRole('status')).toHaveText('En carrera')
  await page.getByRole('button', { name: 'Cambiar a la izquierda' }).tap()
  await expect(page.getByText(/Distancia: [1-9]/)).toBeVisible()
  await page.getByRole('button', { name: 'Pausar' }).tap()
  await expect(page.getByRole('status')).toHaveText('En pausa')
  await page.getByRole('link', { name: '← Juegos' }).tap()
  await expect(page.locator('canvas')).toHaveCount(0)
})
