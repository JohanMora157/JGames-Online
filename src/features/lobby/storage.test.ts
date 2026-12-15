import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import { expect, it } from 'vitest'
it('protects room membership, ready/start and private listing', async () => {
  const db = new PGlite()
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      create schema realtime;
      create table realtime.messages(extension text);
      create function realtime.topic() returns text language sql stable as $$ select ''::text $$;`)
    const folder = new URL('../../../supabase/migrations/', import.meta.url)
    for (const file of readdirSync(folder).filter(name => name.endsWith('.sql')).sort()) {
      await db.exec(readFileSync(new URL(file, folder), 'utf8'))
    }
    const users = Array.from({ length: 3 }, (_, index) => '00000000-0000-4000-8000-00000000000' + (index + 1))
    for (const user of users) await db.query('insert into auth.users values ($1)', [user])
    await db.exec('set role authenticated')
    const identify = (index: number) => db.query("select set_config('request.jwt.claim.sub', $1, false)", [users[index]])
    async function call(action: string, code: string | null = null, ready: boolean | null = null) {
      const result = await db.query<{ room: { id: string; code: string; status: string; members: unknown[] } }>(
        "select public.room_lobby($1,'pong',$2,'private','Test',$3) as room", [action, code, ready])
      return result.rows[0].room
    }
    await identify(0)
    const room = await call('create')
    expect(room.code).toHaveLength(8)
    expect((await db.query("select * from public.list_public_rooms('pong')")).rows).toHaveLength(0)
    await expect(call('start', room.code)).rejects.toThrow('NOT_READY')
    await identify(1)
    await expect(call('get', room.code)).rejects.toThrow('ROOM_UNAVAILABLE')
    expect((await call('join', room.code)).members).toHaveLength(2)
    await call('ready', room.code, true)
    expect((await db.query('select public.reserve_room_fallback($1) as lease', [room.code])).rows[0]).toEqual({ lease: null })
    await identify(2)
    await expect(call('join', room.code)).rejects.toThrow('ROOM_FULL')
    await identify(0)
    expect((await db.query('select public.reserve_room_fallback($1) as lease', [room.code])).rows[0]).toMatchObject({ lease: expect.any(Date) })
    await call('ready', room.code, true)
    expect((await call('start', room.code)).status).toBe('playing')
    expect((await call('rematch', room.code)).status).toBe('waiting')
    await call('leave', room.code)
    await identify(1)
    expect((await call('get', room.code)).status).toBe('closed')
  } finally { await db.close() }
}, 30_000)
