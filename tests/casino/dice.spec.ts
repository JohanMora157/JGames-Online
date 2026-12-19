import { test, expect } from '@playwright/test'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'

test('guest plays, refreshes, closes and checks both boards against local SQL', async ({ page, context }) => {
  test.setTimeout(150000)
  const db = new PGlite()
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
 create function auth.uid() returns uuid language sql as $$select '10000000-0000-4000-8000-000000000001'::uuid$$;`)
    await db.exec(readFileSync('supabase/migrations/20261218000100_casino.sql', 'utf8'))
    await db.exec(
      `create or replace function casino.draw(size int) returns int language sql as $$select 1$$; set role authenticated`,
    )
    await context.route('https://casino.invalid/**', async (route) => {
      const req = route.request()
      const url = new URL(req.url())
      const user = {
        id: '10000000-0000-4000-8000-000000000001',
        aud: 'authenticated',
        role: 'authenticated',
        app_metadata: {},
        user_metadata: {},
        created_at: new Date().toISOString(),
      }
      if (url.pathname.includes('/auth/'))
        return route.fulfill({
          json: { access_token: 'fake', refresh_token: 'fake', expires_in: 3600, token_type: 'bearer', user },
        })
      if (url.pathname.endsWith('/casino_top'))
        return route.fulfill({
          json: (await db.query('select * from public.casino_top($1)', [req.postDataJSON().board])).rows,
        })
      const result = await db.query<{ v: unknown }>('select public.casino_command($1) v', [
        JSON.stringify(req.postDataJSON().cmd),
      ])
      await route.fulfill({ json: result.rows[0].v })
    })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/casino')
    await expect(page.locator('.casino-card')).toHaveCount(7)
    await page.waitForLoadState('networkidle')
    await page.screenshot({ path: 'test-results/ref/catalogMobile.png', fullPage: true })
    await page.setViewportSize({ width: 1366, height: 768 })
    await page.screenshot({ path: 'test-results/ref/catalog.png' })
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto('/casino/jugar/dice')
    await page.getByLabel('Apodo').fill('Ángel')
    await page.getByText(/Comenzar con/).click()
    await expect(page.getByText('Saldo 50.000')).toBeVisible()
    const sibling = await context.newPage()
    await sibling.goto('/casino/jugar/dice')
    await expect(sibling.getByText('Saldo 50.000')).toBeVisible()
    await page.bringToFront()
    await page.getByText('Lanzar dados').click()
    await expect(page.getByText('Saldo 51.400')).toBeVisible()
    await sibling.bringToFront()
    await expect(sibling.getByText('Saldo 51.400')).toBeVisible()
    await sibling.close()
    await page.reload()
    await expect(page.getByText('Saldo 51.400')).toBeVisible()
    await expect(page.getByRole('img', { name: 'Dado 2' })).toHaveCount(2)
    await page.waitForTimeout(950)
    for (const [width, height] of [
      [360, 800],
      [390, 844],
      [768, 1024],
      [1366, 768],
      [1920, 1080],
    ]) {
      await page.setViewportSize({ width, height })
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      await page.screenshot({ path: 'test-results/ref/dice' + width + '.png' })
    }
    await page.getByRole('button', { name: 'Finalizar sesión' }).click()
    await page.getByText('Confirmar cierre').click()
    await expect(page.getByText('Saldo final 51.400')).toBeVisible()
    await page.getByText('Ver ranking').click()
    await expect(page.locator('li')).toContainText('51.400')
    await page.getByRole('link', { name: 'Dados' }).click()
    await expect(page.locator('li')).toContainText('1.400')
    await page.goto('/casino/jugar/slots')
    await page.getByLabel('Apodo').fill('Nueva')
    await page.getByText(/Comenzar con/).click()
    await page.getByRole('button', { name: 'Girar' }).click()
    await expect(page.getByText('Saldo 63.000')).toBeVisible()
    await page.waitForTimeout(1400)
    await page.screenshot({ path: 'test-results/ref/slots.png' })
    await page.goto('/casino/jugar/plinko')
    await page.getByText('Soltar bola').click()
    const frames = await page.evaluate(async () => {
      const samples: number[] = []
      let previous = performance.now()
      for (let i = 0; i < 60; i++) {
        const now = await new Promise<number>((resolve) => requestAnimationFrame(resolve))
        samples.push(now - previous)
        previous = now
      }
      return samples.sort((a, b) => a - b)
    })
    console.log('Plinko rAF median/p95 ms', frames[30].toFixed(1), frames[56].toFixed(1))
    await expect(page.getByText('Saldo 76.000')).toBeVisible()
    await page.waitForTimeout(1600)
    await page.screenshot({ path: 'test-results/ref/plinko.png' })
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto('/casino/jugar/mines')
    await page.getByText('Abrir tablero').click()
    await page.getByRole('button', { name: 'Casilla 1', exact: true }).click()
    await expect(page.getByText('Cobrar 1.250')).toBeVisible()
    await page.reload()
    await page.getByRole('button', { name: 'Casilla 25', exact: true }).click()
    await page.getByText('Cobrar 1.578').click()
    await expect(page.getByText('Saldo 76.578')).toBeVisible()
    await page.waitForTimeout(600)
    await page.screenshot({ path: 'test-results/ref/mines.png' })
    await page.goto('/casino/jugar/roulette')
    await page.getByText('Rojo', { exact: true }).click()
    await page.getByRole('button', { name: 'Girar · 100' }).click()
    await expect(page.getByText('Saldo 76.678')).toBeVisible()
    await page.getByRole('button', { name: 'Saltar animación' }).click()
    await expect(page.getByText('1 · Rojo')).toBeVisible()
    await page.screenshot({ path: 'test-results/ref/roulette-mobile.png', fullPage: true })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto('/casino/jugar/blackjack')
    await page.getByRole('button', { name: 'Repartir' }).click()
    await expect(page.getByText(/Tu turno/)).toBeVisible()
    await page.screenshot({ path: 'test-results/ref/bj-mobile.png', fullPage: true })
    await page.getByText('Plantarse').click()
    await expect(page.getByText(/Tu turno/)).toHaveCount(0)
    await page.goto('/casino')
    for (let i = 0; i < 20; i++) {
      await page.getByRole('link', { name: '← Arcade' }).click()
      await expect(page.locator('.card')).toHaveCount(6)
      await page.getByRole('link', { name: 'Casino', exact: true }).click()
      await expect(page.locator('.casino-card')).toHaveCount(7)
    }
  } finally {
    await db.close()
  }
})
