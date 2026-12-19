import {test,expect} from '@playwright/test'
import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'

test('guest plays, refreshes, closes and checks both boards against local SQL', async({page,context})=>{
 test.setTimeout(90000)
 const db=new PGlite()
 try{
 await db.exec(`create role anon; create role authenticated; create schema auth;
 create function auth.uid() returns uuid language sql as $$select '10000000-0000-4000-8000-000000000001'::uuid$$;`)
 await db.exec(readFileSync('supabase/migrations/20261218000100_casino.sql','utf8'))
 await db.exec(`create or replace function casino.draw(size int) returns int language sql as $$select 1$$; set role authenticated`)
 await context.route('https://casino.invalid/**',async route=>{
 const req=route.request()
 const url=new URL(req.url())
 const user={id:'10000000-0000-4000-8000-000000000001',aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{},created_at:new Date().toISOString()}
 if(url.pathname.includes('/auth/'))return route.fulfill({json:{access_token:'fake',refresh_token:'fake',expires_in:3600,token_type:'bearer',user}})
 if(url.pathname.endsWith('/casino_top'))return route.fulfill({json:(await db.query("select * from public.casino_top($1)",[req.postDataJSON().board])).rows})
 const result=await db.query<{v:unknown}>('select public.casino_command($1) v',[JSON.stringify(req.postDataJSON().cmd)])
 await route.fulfill({json:result.rows[0].v})
 })
 await page.setViewportSize({width:390,height:844})
 await page.goto('/casino/jugar/dice')
 await page.getByLabel('Apodo').fill('Ángel')
 await page.getByText(/Comenzar con/).click()
 await expect(page.getByText('Saldo 50.000')).toBeVisible()
 await page.getByText('Lanzar dados').click()
 await expect(page.getByText('Saldo 51.400')).toBeVisible()
 await page.reload()
 await expect(page.getByText('Saldo 51.400')).toBeVisible()
 await expect(page.getByRole('img',{name:'Dado 2'})).toHaveCount(2)
 await page.waitForTimeout(950)
 for(const [width,height] of [[360,800],[390,844],[768,1024],[1366,768],[1920,1080]]){
 await page.setViewportSize({width,height})
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(width)
 await page.screenshot({path:'test-results/ref/dice'+width+'.png'})
 }
 await page.getByRole('button',{name:'Finalizar sesión'}).click()
 await page.getByText('Confirmar cierre').click()
 await expect(page.getByText('Saldo final 51.400')).toBeVisible()
 await page.getByText('Ver ranking').click()
 await expect(page.locator('li')).toContainText('51.400')
 await page.getByRole('link',{name:'Dados'}).click()
 await expect(page.locator('li')).toContainText('1.400')
 await page.goto('/casino/jugar/slots')
 await page.getByLabel('Apodo').fill('Nueva')
 await page.getByText(/Comenzar con/).click()
 await page.getByRole('button',{name:'Girar'}).click()
 await expect(page.getByText('Saldo 63.000')).toBeVisible()
 await page.waitForTimeout(1400)
 await page.screenshot({path:'test-results/ref/slots.png'})
 await page.goto('/casino/jugar/plinko')
 await page.getByText('Soltar bola').click()
 await expect(page.getByText('Saldo 76.000')).toBeVisible()
 await page.waitForTimeout(1600)
 await page.screenshot({path:'test-results/ref/plinko.png'})
 }finally{await db.close()}
})
