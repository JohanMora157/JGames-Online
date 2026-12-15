import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

it('stores private suggestions once and only leases due notifications', async () => {
  const db = new PGlite()
  const suggestionId = (id: number) => '10000000-0000-4000-8000-' + id.toString().padStart(12, '0')
  const submit = async (id: number, message = '  Agregar otro juego  ') => {
    const { rows } = await db.query<{ status: string }>('select public.submit_suggestion($1, $2) status', [suggestionId(id), message])
    return rows[0].status
  }
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role;
      create schema auth;
      create function auth.uid() returns uuid language sql as
      $$select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid$$;
    `)
    await db.exec(readFileSync(new URL('../../../supabase/migrations/20261215000100_suggestions.sql', import.meta.url), 'utf8'))

    await db.exec('set role anon')
    await expect(submit(1)).rejects.toThrow('permission denied')
    await expect(db.query('select message from public.suggestions')).rejects.toThrow('permission denied')
    await db.exec('set role authenticated')
    await expect(submit(1)).rejects.toThrow('Authentication required')
    await db.query("select set_config('request.jwt.claim.sub', $1, false)", [suggestionId(900)])
    await expect(submit(1, '   corta ')).rejects.toThrow('Invalid suggestion')
    await expect(submit(1, 'a'.repeat(1501))).rejects.toThrow('Invalid suggestion')
    expect(await submit(1)).toBe('saved')
    expect(await submit(1)).toBe('saved')
    expect(await submit(2)).toBe('saved')
    expect(await submit(3)).toBe('saved')
    expect(await submit(4)).toBe('limited')
    expect(await submit(1)).toBe('saved')
    await expect(db.query('select id from public.suggestions')).rejects.toThrow('permission denied')
    await expect(db.query('select public.claim_suggestion_emails()')).rejects.toThrow('permission denied')
    await expect(db.query('select public.mark_suggestion_email_sent($1)', [suggestionId(1)])).rejects.toThrow('permission denied')

    await db.exec('set role service_role')
    const first = await db.query<{ id: string; message: string }>('select * from public.claim_suggestion_emails()')
    expect(first.rows.map(row => row.id).sort()).toEqual([1, 2, 3].map(suggestionId))
    expect(first.rows[0].message).toBe('Agregar otro juego')
    expect((await db.query('select * from public.claim_suggestion_emails()')).rows).toHaveLength(0)
    await db.query('select public.mark_suggestion_email_sent($1)', [suggestionId(1)])

    await db.exec('reset role')
    await db.exec("update public.suggestions set email_next_attempt_at = now() - interval '1 minute'")
    await db.exec('set role service_role')
    const retry = await db.query<{ id: string }>('select * from public.claim_suggestion_emails()')
    expect(retry.rows.map(row => row.id).sort()).toEqual([2, 3].map(suggestionId))
  } finally {
    await db.close()
  }
}, 30_000)
