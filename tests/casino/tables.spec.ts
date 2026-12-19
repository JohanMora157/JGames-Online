import { test, expect } from '@playwright/test'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'

test('two isolated browsers share one roulette outcome', async ({ browser }) => {
  test.setTimeout(100000)
  const db = new PGlite()
  const pages = await Promise.all([browser.newPage(), browser.newPage()])
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
 create function auth.uid() returns uuid language sql as $$select current_setting('app.player')::uuid$$;`)
    await db.exec(readFileSync('supabase/migrations/20261218000100_casino.sql', 'utf8'))
    await db.exec(
      'create or replace function casino.draw(size int) returns int language sql as $$select 1%size$$',
    )
    for (const [i, page] of pages.entries()) {
      const id = '10000000-0000-4000-8000-00000000000' + (i + 1)
      await page.route('https://casino.invalid/**', async (route) => {
        const req = route.request()
        const path = new URL(req.url()).pathname
        if (path.includes('/auth/'))
          return route.fulfill({
            json: {
              access_token: 'fake',
              refresh_token: 'fake',
              expires_in: 3600,
              token_type: 'bearer',
              user: { id, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} },
            },
          })
        if (path.endsWith('casino_tables')) return route.fulfill({ json: [] })
        const json = await db.transaction(async (tx) => {
          await tx.exec("set local role authenticated;set local app.player='" + id + "'")
          return (
            await tx.query<{ v: unknown }>('select public.casino_command($1) v', [
              JSON.stringify(req.postDataJSON().cmd),
            ])
          ).rows[0].v
        })
        await route.fulfill({ json })
      })
      await page.goto(i ? pages[0].url().replace(/.*\/casino/, '/casino') : '/casino/mesas/roulette')
      await page.getByLabel('Apodo').fill('Luz')
      await page.getByText(/Comenzar con/).click()
      await page.getByRole('button', { name: i ? 'Unirme' : 'Crear privada' }).click()
      await expect(page.locator('code')).toBeVisible()
    }
    for (const page of pages) {
      await page.getByText('Sincronizar mesa').click()
      await page.getByText('Rojo', { exact: true }).click()
      await page.getByText('Confirmar · 100').click()
      await expect(page.getByText(/Confirmado · 100/)).toBeVisible()
    }
    await db.exec('update casino.rooms set due=now()')
    for (const page of pages) {
      await page.reload()
      await expect(page.getByText('Saldo 50.100')).toBeVisible()
      await expect(page.getByText('1 · Rojo')).toBeVisible()
    }
    await pages[0].waitForTimeout(2200)
    await pages[0].screenshot({ path: 'test-results/ref/roulette.png' })
    for (const page of pages) await page.getByText('Salir de mesa').click()
    await db.exec(
      'create or replace function casino.deck() returns int[] language sql as $$select array[9,7,4,17,5,8,10,11]$$',
    )
    for (const [i, page] of pages.entries()) {
      await expect(page.locator('code')).toHaveCount(0)
      await page.goto(i ? pages[0].url().replace(/.*\/casino/, '/casino') : '/casino/mesas/blackjack')
      await page.getByRole('button', { name: i ? 'Unirme' : 'Crear privada' }).click()
      await expect(page.locator('code')).toBeVisible()
    }
    for (const page of pages) {
      await page.getByText('Sincronizar mesa').click()
      await page.getByRole('button', { name: 'Repartir' }).click()
      await expect(page.getByText('Reserva 1.000')).toBeVisible()
    }
    for (const page of pages) {
      await page.reload()
      await expect(page.getByText(/Tu turno/)).toBeVisible()
      await expect(page.getByLabel('Carta oculta')).toHaveCount(1)
      await page.screenshot({ path: 'test-results/ref/blackjack.png' })
      await page.getByText('Plantarse').click()
      await expect(page.getByText(/Tu turno/)).toHaveCount(0)
    }
    for (const page of pages) {
      await page.reload()
      await expect(page.getByText('Saldo 49.100')).toBeVisible()
    }
    for (const page of pages) await page.getByText('Salir de mesa').click()
    await db.exec(
      'create or replace function casino.deck() returns int[] language sql as $$select array(select generate_series(0,51))$$',
    )
    for (const [i, page] of pages.entries()) {
      await expect(page.locator('code')).toHaveCount(0)
      await page.goto(i ? pages[0].url().replace(/.*\/casino/, '/casino') : '/casino/mesas/poker')
      await page.getByRole('button', { name: i ? 'Unirme' : 'Crear privada' }).click()
      await expect(page.locator('code')).toBeVisible()
    }
    for (const page of pages) {
      await page.getByText('Sincronizar mesa').click()
      await page.getByText('Confirmar entrada').click()
      await expect(page.getByText('Saldo 48.100')).toBeVisible()
    }
    for (const [step, i] of [0, 1, 1, 0, 1, 0, 1, 0].entries()) {
      const page = pages[i]
      await page.reload()
      await expect(page.getByText('Tu turno')).toBeVisible()
      if (await page.getByText('Igualar 50').count()) {
        await expect(page.locator('.playing-card')).toHaveCount(2)
        await page.getByText('Igualar 50').click()
      } else await page.getByText('Pasar', { exact: true }).click()
      if (step === 1) await expect(page.locator('.playing-card')).toHaveCount(5)
      else await expect(page.getByText('Tu turno')).toHaveCount(0)
    }
    for (const page of pages) {
      await page.reload()
      await expect(page.getByText('Otra mano')).toBeVisible()
      await page.waitForTimeout(750)
      await page.screenshot({ path: 'test-results/ref/poker.png' })
      await page.getByText('Otra mano').click()
      await expect(page.getByText('Otra mano')).toHaveCount(0)
    }
    await expect(pages[1].getByText('Tu turno')).toBeVisible()
  } finally {
    for (const p of pages) await p.close()
    await db.close()
  }
})
