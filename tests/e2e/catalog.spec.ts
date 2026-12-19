import { expect, test } from '@playwright/test'
for (const [width, height] of [[360,800],[390,844],[768,1024],[1366,768],[1920,1080]]) {
  test(`catalog and navigation at ${width}×${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await expect(page.locator('.card')).toHaveCount(6)
    await expect(page.getByRole('link', { name: 'Casino' })).toHaveCount(0)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    await page.getByRole('button', { name: 'Online', exact: true }).click()
    await expect(page.locator('.card')).toHaveCount(4)
    await page.getByRole('link', { name: /Pong/ }).click()
    await expect(page.getByRole('heading', { name: 'Pong' })).toBeVisible()
    await page.getByRole('link', { name: 'Clasificaciones' }).click()
    await expect(page.getByRole('heading', { name: 'Clasificaciones' })).toBeVisible()
  })
}
