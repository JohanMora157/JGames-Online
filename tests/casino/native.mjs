import {createRequire} from 'node:module'
import {mkdtemp,readFile} from 'node:fs/promises'
import {randomBytes,randomUUID} from 'node:crypto'
import {createServer} from 'node:net'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const requireLocal=createRequire(resolve('test-results/pg-polish/package.json'))
const Pg=(await import(pathToFileURL(requireLocal.resolve('embedded-postgres')).href)).default
const probe=createServer()
await new Promise(done=>probe.listen(0,'127.0.0.1',done))
const port=probe.address().port
await new Promise(done=>probe.close(done))
const db=new Pg({databaseDir:await mkdtemp('test-results/pg-polish/casino-'),port,initdbFlags:['--encoding=UTF8','--locale=C'],password:randomBytes(24).toString('hex'),persistent:true,onLog(){}})
const clients=[]
await db.initialise()
await db.start()
try{
 const admin=db.getPgClient()
 clients.push(admin)
 await admin.connect()
 await admin.query(`create role anon; create role authenticated; create schema auth;
 create function auth.uid() returns uuid language sql as $$select current_setting('app.player')::uuid$$;`)
 await admin.query(await readFile('supabase/migrations/20261218000100_casino.sql','utf8'))
 const workers=Array.from({length:20},()=>db.getPgClient())
 clients.push(...workers)
 await Promise.all(workers.map(c=>c.connect()))
 await Promise.all(workers.map((c,i)=>c.query("select casino.rank('dice',gen_random_uuid(),'Test',$1)",[i+1])))
 const top=await admin.query("select value::int from casino.scores where game='dice' order by value desc")
 assert.deepEqual(top.rows.map(x=>x.value),[20,19,18,17,16,15,14,13,12,11])
 const uid=randomUUID()
 await Promise.all(workers.map(c=>c.query("set role authenticated;set app.player='"+uid+"'")))
 const call=async(c,cmd)=>(await c.query('select public.casino_command($1) v',[cmd])).rows[0].v
 const ticket=(await call(workers[0],{})).ticket

 const sessions=await Promise.all(workers.map(c=>call(c,{op:'start',ticket,key:randomUUID(),nick:'Test'})))
 assert.equal(new Set(sessions.map(x=>x.session.id)).size,1)
 const s=sessions[0].session
 const roll={op:'dice',id:s.id,rev:s.rev,key:randomUUID(),amount:1000,choice:'seven'}
 const plays=await Promise.all(workers.map(c=>call(c,roll)))
 assert.ok(plays.every(x=>x.session.rounds===1&&x.session.balance===plays[0].session.balance))
 const endings=await Promise.all(workers.map(c=>call(c,{op:'finish',key:randomUUID(),id:s.id,rev:1})))
 assert.ok(endings.every(x=>x.session.ended===endings[0].session.ended))
 console.log('20 connections: strict top 10, one session, one settlement, one close')
}finally{await Promise.allSettled(clients.map(c=>c.end()));await db.stop()}
