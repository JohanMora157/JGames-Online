import { createRequire } from 'node:module'
import { mkdtemp, readFile } from 'node:fs/promises'
import { randomBytes, randomUUID } from 'node:crypto'
import { createServer } from 'node:net'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const requireLocal = createRequire(resolve('test-results/pg-polish/package.json'))
const Pg = (await import(pathToFileURL(requireLocal.resolve('embedded-postgres')).href)).default
const probe = createServer()
await new Promise((done) => probe.listen(0, '127.0.0.1', done))
const port = probe.address().port
await new Promise((done) => probe.close(done))
const db = new Pg({
  databaseDir: await mkdtemp('test-results/pg-polish/casino-'),
  port,
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
  password: randomBytes(24).toString('hex'),
  persistent: true,
  onLog() {},
})
const clients = []
await db.initialise()
await db.start()
try {
  const admin = db.getPgClient()
  clients.push(admin)
  await admin.connect()
  await admin.query(`create role anon; create role authenticated; create schema auth;
 create function auth.uid() returns uuid language sql as $$select current_setting('app.player')::uuid$$;`)
  await admin.query(await readFile('supabase/migrations/20261218000100_casino.sql', 'utf8'))
  const workers = Array.from({ length: 20 }, () => db.getPgClient())
  clients.push(...workers)
  await Promise.all(workers.map((c) => c.connect()))
  await Promise.all(
    workers.map((c, i) => c.query("select casino.rank('dice',gen_random_uuid(),'Test',$1)", [i + 1])),
  )
  const top = await admin.query("select value::int from casino.scores where game='dice' order by value desc")
  assert.deepEqual(
    top.rows.map((x) => x.value),
    [20, 19, 18, 17, 16, 15, 14, 13, 12, 11],
  )
  const uid = randomUUID()
  await Promise.all(workers.map((c) => c.query("set role authenticated;set app.player='" + uid + "'")))
  const call = async (c, cmd) => (await c.query('select public.casino_command($1) v', [cmd])).rows[0].v
  const ticket = (await call(workers[0], {})).ticket

  const sessions = await Promise.all(
    workers.map((c) => call(c, { op: 'start', ticket, key: randomUUID(), nick: 'Test' })),
  )
  assert.equal(new Set(sessions.map((x) => x.session.id)).size, 1)
  const s = sessions[0].session
  const roll = { op: 'dice', id: s.id, rev: s.rev, key: randomUUID(), amount: 1000, choice: 'seven' }
  const plays = await Promise.all(workers.map((c) => call(c, roll)))
  assert.ok(plays.every((x) => x.session.rounds === 1 && x.session.balance === plays[0].session.balance))
  const endings = await Promise.all(
    workers.map((c) => call(c, { op: 'finish', key: randomUUID(), id: s.id, rev: 1 })),
  )
  assert.ok(endings.every((x) => x.session.ended === endings[0].session.ended))
  const run = async (c, op) => {
    const { session } = await call(c, {})
    return call(c, { id: session.id, rev: session.rev, key: randomUUID(), ...op })
  }
  await Promise.all(
    workers.map(async (c) => {
      await c.query("set app.player='" + randomUUID() + "'")
      const { ticket } = await call(c, {})
      return call(c, { op: 'start', ticket, key: randomUUID(), nick: 'Test' })
    }),
  )
  const {
    session: { room },
  } = await run(workers[0], { op: 'enter', game: 'roulette', mode: 'private' })
  const join = (c) => run(c, { op: 'enter', mode: 'join', code: room })
  for (const c of workers.slice(1, 5)) await join(c)
  const race = await Promise.all(workers.slice(5).map(join))
  assert.equal(race.filter((r) => r.session.room === room).length, 1)
  assert.equal(race.filter((r) => r.error === 'TABLE_FULL').length, 14)
  const outsider = race.find((r) => r.error === 'TABLE_FULL')
  assert.equal(outsider.session.table, null)
  const { session } = await call(workers[0], {})
  const {
    rows: [{ bytes: before }],
  } = await admin.query("select pg_total_relation_size('casino.receipts')::int bytes")
  for (const c of workers.slice(0, 2)) {
    const {
      session: { table },
    } = await call(c, {})
    await run(c, { op: 'roulette', tableRev: table.rev, bets: { even: 100 } })
  }
  await admin.query('update casino.rooms set due=now()')
  await Promise.all([admin.query('select casino.sweep()'), ...workers.slice(0, 5).map((c) => call(c, {}))])
  const { session: after } = await call(workers[0], {})
  assert.equal(after.rounds, 1)
  assert.equal(after.reserved, 0)
  const {
    rows: [{ bytes }],
  } = await admin.query("select pg_total_relation_size('casino.receipts')::int bytes")
  console.log(
    'Six seats, one winner for last seat. Session bytes (before/after), receipt allocation delta',
    JSON.stringify(session).length,
    JSON.stringify(after).length,
    bytes - before,
  )
  // SQL payloads only. No HTTP, Auth or Realtime traffic in this benchmark.
  await admin.query(
    'create temporary view measured_receipts as select coalesce(sum(pg_column_size(r)),0)::int bytes from casino.receipts r',
  )
  for (const count of [1, 2, 6]) {
    const group = workers.slice(0, count)
    for (const c of group) {
      await c.query("set app.player='" + randomUUID() + "'")
      const { ticket } = await call(c, {})
      await call(c, { op: 'start', ticket, key: randomUUID(), nick: 'Test' })
    }
    if (count > 1) {
      const {
        session: { room: code },
      } = await run(group[0], { op: 'enter', game: 'roulette', mode: 'public' })
      for (const c of group.slice(1)) await run(c, { op: 'enter', mode: 'join', code })
    }
    const size = async () => (await admin.query('select bytes from measured_receipts')).rows[0].bytes
    const start = await size()
    let ms = 0,
      payload = 0,
      calls = 0
    const measure = async (c, cmd) => {
      const started = performance.now()
      const r = await call(c, cmd)
      ms += performance.now() - started
      payload += Buffer.byteLength(JSON.stringify(r))
      calls++
      assert.equal(r.error, null)
      return r.session
    }
    for (const c of group) {
      const s = await measure(c, {})
      await measure(c, {
        op: 'roulette',
        bets: { even: 100 },
        key: randomUUID(),
        id: s.id,
        rev: s.rev,
        tableRev: s.table?.rev,
      })
    }
    if (count > 1) {
      await admin.query('update casino.rooms set due=now() where due is not null')
      for (const c of group) assert.equal((await measure(c, {})).rounds, 1)
    }
    console.log({ count, calls, payload, ms: ms.toFixed(1), receiptBytes: (await size()) - start })
  }
  console.log('20 connections: strict top 10, one session, one settlement, one close')
} finally {
  await Promise.allSettled(clients.map((c) => c.end()))
  await db.stop()
}
