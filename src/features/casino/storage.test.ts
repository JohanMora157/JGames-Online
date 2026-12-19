import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

it('settles all 36 dice pairs, protects sessions and ranks only confirmed net gains', async () => {
  const db = new PGlite()
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create function auth.uid() returns uuid language sql as $$select current_setting('app.player')::uuid$$;
      set app.player='10000000-0000-4000-8000-000000000001';`)
    await db.exec(readFileSync(new URL('../../../supabase/migrations/20261218000100_casino.sql',import.meta.url),'utf8'))
    const counts = await db.query(`select choice,count(*)::int hits from generate_series(1,6) a,generate_series(1,6) b,
      unnest(array['low','seven','high']) choice where casino.dice(a,b,choice,1000)>0 group by choice order by choice`)
    expect(counts.rows).toEqual([{choice:'high',hits:15},{choice:'low',hits:15},{choice:'seven',hits:6}])
    expect((await db.query('select casino.dice(3,4,\'seven\',1000) gross')).rows).toEqual([{gross:6000}])
    await db.exec('set role authenticated')
    await expect(db.exec('select * from casino.sessions')).rejects.toThrow()
    const call = async (cmd:object={}) => (await db.query<{r:{ticket:string,session:{id:string,rev:number,balance:number,reason:string,last:{net:number}},error?:string}}>('select public.casino_command($1) r',[JSON.stringify(cmd)])).rows[0].r
    const start={op:'start',key:crypto.randomUUID(),ticket:(await call()).ticket,nick:'Ángel'}
    const {session:s}=await call(start)
    expect(s.balance).toBe(50000)
    expect((await call({...start,key:crypto.randomUUID()})).session.id).toBe(s.id)
    const roll={op:'dice',key:crypto.randomUUID(),id:s.id,rev:s.rev,amount:1000,choice:'seven'}
    const result=await call(roll)
    expect(result.session.balance).toBe(50000+result.session.last.net)
    expect((await call(roll)).session).toEqual(result.session)
    expect((await call({...roll,amount:200})).error).toBe('CONFLICT')
    expect((await call({...roll,key:crypto.randomUUID()})).error).toBe('STALE_REVISION')
    await db.exec("set app.player='10000000-0000-4000-8000-000000000002'")
    expect((await call()).session).toBeNull()
    await db.exec("reset role; set app.player='10000000-0000-4000-8000-000000000001'; update casino.sessions set expires=now(); set role authenticated")
    expect((await call()).session.reason).toBe('idle')
    await db.exec("reset role; truncate casino.scores; select casino.rank('general',gen_random_uuid(),'Test',50000+i) from generate_series(-1,20) i; set role anon")
    const top=await db.query("select * from public.casino_top('general')")
    expect(top.rows).toHaveLength(10)
    expect(top.rows[9]).toEqual({nick:'Test',value:50011})
    await expect(db.exec("select public.casino_command('{}')")).rejects.toThrow()
  } finally { await db.close() }
},30000)
