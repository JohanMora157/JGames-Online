import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

it('settles all 36 dice pairs, protects sessions and ranks only confirmed net gains', async () => {
  const db = new PGlite()
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create function auth.uid() returns uuid language sql as $$select current_setting('app.player')::uuid$$;
      set app.player='10000000-0000-4000-8000-000000000001';`)
    await db.exec(
      readFileSync(
        new URL('../../../supabase/migrations/20261218000100_casino.sql', import.meta.url),
        'utf8',
      ),
    )
    expect(
      (
        await db.query(`select casino.points('[0,13,4]') aces,casino.points('[0,5]') soft,
      casino.bj_pay('[0,9]','[9,8]',1000,false) natural_pay,
      casino.bj_pay('[0,9]','[13,11]',1000,false) push,
      casino.bj_pay('[9,10,11]','[9,10,11]',1000,false) bust,
      casino.bj_pay('[0,9]','[9,8]',1000,true) ordinary,
      (select count(distinct c)::int from unnest(casino.deck()) c) unique_cards`)
      ).rows[0],
    ).toEqual({
      aces: 17,
      soft: 17,
      natural_pay: 2500,
      push: 1000,
      bust: 0,
      ordinary: 2000,
      unique_cards: 52,
    })
    expect(
      (
        await db.query(`select casino.seven(array[0,14,28,42,4,9,12]) wheel,
      casino.seven(array[0,9,10,11,12,14,16]) royal,
      casino.pots(array[1000,2500,2500,0,0,0],'{"1":[6],"2":[4],"3":[2]}',1) prizes,
      casino.pots(array[101,101,101,0,0,0],'{"1":[4],"2":[4]}',1) odd`)
      ).rows[0],
    ).toEqual({
      wheel: [4, 5],
      royal: [8, 14],
      prizes: [3000, 3000, 0, 0, 0, 0],
      odd: [151, 152, 0, 0, 0, 0],
    })
    for (const [category, cards] of [
      [0, [0, 15, 30, 45, 8]],
      [1, [0, 13, 30, 45, 8]],
      [2, [0, 13, 30, 43, 8]],
      [3, [0, 13, 26, 45, 8]],
      [4, [0, 14, 28, 42, 4]],
      [5, [0, 2, 4, 6, 8]],
      [6, [0, 13, 26, 45, 6]],
      [7, [0, 13, 26, 39, 8]],
      [8, [0, 1, 2, 3, 4]],
    ] as const) {
      expect((await db.query('select (casino.five($1))[1] as category', [cards])).rows[0]).toEqual({
        category,
      })
    }
    expect(
      (
        await db.query(`select count(*)::int sectors from generate_series(0,36) n
      where casino.roulette(jsonb_build_object(n::text,100),n)=3600
      and casino.roulette('{"red":100,"black":100}',n)=case when n=0 then 0 else 200 end
      and casino.roulette('{"c1":100,"c2":100,"c3":100}',n)=case when n=0 then 0 else 300 end
      and casino.roulette('{"d1":100,"d2":100,"d3":100}',n)=case when n=0 then 0 else 300 end`)
      ).rows[0],
    ).toEqual({ sectors: 37 })
    const reels =
      await db.query(`with spins as (select casino.slots(array[a,b,c]) x from generate_series(0,5) a,generate_series(0,5) b,generate_series(0,5) c)
      select count(*) filter(where x>1)::int triples,count(*) filter(where x=1)::int pairs,count(*) filter(where x=0)::int losses,sum(x)::int total from spins`)
    expect(reels.rows[0]).toEqual({ triples: 6, pairs: 90, losses: 120, total: 216 })
    const paths = await db.query<{ n: number; payout: number }>(
      `select count(*)::int n,casino.plinko(bit_count(a::bit(8))::int) payout from generate_series(0,255) a group by bit_count(a::bit(8)) order by bit_count(a::bit(8))`,
    )
    expect(paths.rows.map((x) => x.n)).toEqual([1, 8, 28, 56, 70, 56, 28, 8, 1])
    expect(paths.rows.reduce((sum, x) => sum + x.n * x.payout, 0)).toBe(25600)
    expect(
      (await db.query('select casino.mine_return(1000,5,1) a,casino.mine_return(1000,5,2) b')).rows[0],
    ).toEqual({ a: 1250, b: 1578 })
    const counts =
      await db.query(`select choice,count(*)::int hits from generate_series(1,6) a,generate_series(1,6) b,
      unnest(array['low','seven','high']) choice where casino.dice(a,b,choice,1000)>0 group by choice order by choice`)
    expect(counts.rows).toEqual([
      { choice: 'high', hits: 15 },
      { choice: 'low', hits: 15 },
      { choice: 'seven', hits: 6 },
    ])
    expect((await db.query("select casino.dice(3,4,'seven',1000) gross")).rows).toEqual([{ gross: 6000 }])
    await db.exec('set role authenticated')
    await expect(db.exec('select * from casino.sessions')).rejects.toThrow()
    const call = async (cmd: object = {}) =>
      (
        await db.query<{
          r: {
            ticket: string
            session: {
              id: string
              rev: number
              room: string
              stack: number
              table: { rev: number; result: { number: number; turn: number; board: number[] } }
              pending: { safe: number[]; cash: number }
              reserved: number
              balance: number
              reason: string
              last: { net: number }
            }
            error?: string
          }
        }>('select public.casino_command($1) r', [JSON.stringify(cmd)])
      ).rows[0].r
    const start = { op: 'start', key: crypto.randomUUID(), ticket: (await call()).ticket, nick: 'Ángel' }
    const { session: s } = await call(start)
    expect(s.balance).toBe(50000)
    expect((await call({ ...start, key: crypto.randomUUID() })).session.id).toBe(s.id)
    const roll = { op: 'dice', key: crypto.randomUUID(), id: s.id, rev: s.rev, amount: 1000, choice: 'seven' }
    const result = await call(roll)
    expect(result.session.balance).toBe(50000 + result.session.last.net)
    expect((await call(roll)).session).toEqual(result.session)
    expect((await call({ ...roll, amount: 200 })).error).toBe('CONFLICT')
    expect((await call({ ...roll, key: crypto.randomUUID() })).error).toBe('STALE_REVISION')
    const beginMine = {
      op: 'mines',
      key: crypto.randomUUID(),
      id: s.id,
      rev: result.session.rev,
      amount: 1000,
      count: 5,
    }
    const mine = await call(beginMine)
    expect(mine.session.reserved).toBe(1000)
    expect(JSON.stringify(mine)).not.toContain('hidden')
    expect((await call()).session).toEqual(mine.session)
    await db.exec('reset role; update casino.sessions set hidden=array[0,1,2,3,4]; set role authenticated')
    const reveal = { op: 'reveal', key: crypto.randomUUID(), id: s.id, rev: mine.session.rev, cell: 6 }
    const hit = await call(reveal)
    expect(hit.session.pending.cash).toBe(1250)
    expect((await call(reveal)).session).toEqual(hit.session)
    expect((await call({ ...reveal, key: crypto.randomUUID(), rev: hit.session.rev })).error).toBe(
      'ALREADY_OPEN',
    )
    expect((await call({ ...reveal, key: crypto.randomUUID(), rev: hit.session.rev, cell: 25 })).error).toBe(
      'INVALID',
    )
    const second = await call({ ...reveal, key: crypto.randomUUID(), rev: hit.session.rev, cell: 7 })
    expect(second.session.pending.cash).toBe(1578)
    await db.exec("set app.player='10000000-0000-4000-8000-000000000002'")
    expect((await call()).session).toBeNull()
    await db.exec(
      "reset role; set app.player='10000000-0000-4000-8000-000000000001'; update casino.sessions set expires=now(); set role authenticated",
    )
    const closed = (await call()).session
    expect(closed.reason).toBe('idle')
    expect(closed.balance).toBe(result.session.balance + 578)
    expect(closed.reserved).toBe(0)
    await db.exec('reset role')
    expect(
      (
        await db.query(
          `select casino.roulette('{"7":100,"black":100}',7) win,casino.roulette('{"even":100}',0) zero`,
        )
      ).rows[0],
    ).toEqual({ win: 3600, zero: 0 })
    await db.exec('set role authenticated')
    const player = async (n: number) =>
      db.exec("set app.player='10000000-0000-4000-8000-00000000000" + n + "'")
    const act = async (data: object) => {
      const current = (await call()).session
      return call({ ...data, id: current.id, rev: current.rev, key: crypto.randomUUID() })
    }
    const open = async () => call({ ...start, ticket: (await call()).ticket, key: crypto.randomUUID() })
    await open()
    const room = (await act({ op: 'enter', game: 'roulette', mode: 'private' })).session.room
    expect(room).toHaveLength(8)
    expect((await db.query("select * from public.casino_tables('roulette')")).rows).toHaveLength(0)
    await player(2)
    await open()
    await act({ op: 'enter', mode: 'join', code: room })
    for (const n of [1, 2]) {
      await player(n)
      const tableRev = (await call()).session.table.rev
      const wager = await act({ op: 'roulette', bets: { red: 100 }, tableRev })
      expect(wager.session.reserved).toBe(100)
    }
    await db.exec(
      'reset role; update casino.rooms set due=now(); select casino.sweep(); set role authenticated',
    )
    const first = (await call()).session
    expect(first.reserved).toBe(0)
    await player(1)
    expect((await call()).session.table.result).toEqual(first.table.result)
    await act({ op: 'leave' })
    expect((await call()).session.table).toBeNull()
    await db.exec(
      `reset role; create or replace function casino.deck() returns int[] language sql as $$select array[9,7,4,17,5,8,10,11]$$; set role authenticated`,
    )
    const before = (await call()).session.balance
    const dealt = await act({ op: 'blackjack', amount: 1000 })
    expect(dealt.session.reserved).toBe(1000)
    expect(dealt.session.table.result).toEqual({ dealer: [9], turn: 1 })
    const split = await act({ op: 'card', move: 'split', tableRev: dealt.session.table.rev })
    expect(split.session.reserved).toBe(2000)
    const doubled = await act({ op: 'card', move: 'double', tableRev: split.session.table.rev })
    expect(doubled.session.reserved).toBe(3000)
    const end = await act({ op: 'card', move: 'stand', tableRev: doubled.session.table.rev })
    expect(end.session.reserved).toBe(0)
    expect(end.session.balance).toBe(before + 1000)
    const poker = (await act({ op: 'enter', mode: 'public', game: 'poker' })).session.room
    await player(2)
    await act({ op: 'leave' })
    for (let n = 2; n <= 6; n++) {
      await player(n)
      if (n > 2) await open()
      expect((await act({ op: 'enter', mode: 'join', code: poker })).session.room).toBe(poker)
    }
    await db.exec(
      'reset role; create or replace function casino.deck() returns int[] language sql as $$select array(select generate_series(0,51))$$; set role authenticated',
    )
    for (let n = 1; n <= 6; n++) {
      await player(n)
      const tableRev = (await call()).session.table.rev
      expect((await act({ op: 'buy', amount: n * 1000, tableRev })).session.stack).toBe(n * 1000)
    }
    let table = (await call()).session.table
    expect(table.result.turn).toBe(4)
    for (let n = 0; n < 6; n++) {
      await player(table.result.turn)
      const response = await act({ op: 'poker', move: 'allin', tableRev: table.rev })
      expect(response.error).toBeNull()
      table = (await call()).session.table
      if (!table) break
    }
    await db.exec('reset role')
    expect(
      (
        await db.query(
          'select sum(stack)::int stacks,sum(reserved)::int reserves from casino.sessions where room is not null',
        )
      ).rows[0],
    ).toEqual({ stacks: 21000, reserves: 0 })
    await db.exec(
      "reset role; truncate casino.scores; select casino.rank('general',gen_random_uuid(),'Test',50000+i) from generate_series(-1,20) i; set role anon",
    )
    const top = await db.query("select * from public.casino_top('general')")
    expect(top.rows).toHaveLength(10)
    expect(top.rows[9]).toEqual({ nick: 'Test', value: 50011 })
    await expect(db.exec("select public.casino_command('{}')")).rejects.toThrow()
    await db.exec('reset role')
    expect(
      (await db.query(`select casino.rank('general',gen_random_uuid(),'Tie',50011) tied`)).rows[0],
    ).toEqual({ tied: null })
    await db.exec(`select casino.rank('general',gen_random_uuid(),'New',50012);
      update casino.sessions set expires=now()-interval '25 hours';
      update casino.receipts set created=now()-interval '25 hours';
      select casino.sweep(); select casino.sweep();`)
    expect(
      (
        await db.query(
          "select count(*)::int n,min(value)::int cutoff from casino.scores where game='general'",
        )
      ).rows[0],
    ).toEqual({ n: 10, cutoff: 50012 })
    await player(1)
    await db.exec('set role authenticated')
    expect((await call(start)).error).toBe('STALE_REVISION')
    expect((await call(roll)).error).toBe('SESSION_EXPIRED')
    await open()
    const blank = await act({ op: 'mines', amount: 1000, count: 3 })
    expect(blank.session.reserved).toBe(1000)
    expect((await act({ op: 'finish' })).session.balance).toBe(50000)
    await open()
    await act({ op: 'mines', amount: 1000, count: 5 })
    await db.exec(
      'reset role; update casino.sessions set hidden=array[0,1,2,3,4] where pending is not null; set role authenticated',
    )
    for (let i = 5; i < 13; i++) await act({ op: 'reveal', cell: i })
    expect((await call()).session.reserved).toBe(0)
    expect((await call()).session.balance).toBeGreaterThan(50000)
  } finally {
    await db.close()
  }
}, 30000)
