create schema casino;
revoke all on schema casino from public, anon, authenticated;
create table casino.boards(game text primary key, enabled boolean not null default true);
insert into casino.boards values ('general'),('dice'),('slots'),('plinko'),('mines'),('roulette'),('blackjack'),('poker');
create table casino.scores(
 seq bigint generated always as identity primary key,
 game text not null references casino.boards, source uuid not null, nick text not null,
 value bigint not null check(value>0), unique(game,source)
);
create index on casino.scores(game,value desc,seq);
create table casino.sessions(
 id uuid primary key default gen_random_uuid(), player uuid not null, nick text not null,
 rev integer not null default 0, balance bigint not null default 50000 check(balance between 0 and 9007199254740991),
 started timestamptz not null default clock_timestamp(), expires timestamptz not null default clock_timestamp()+interval '30 min',
 ended timestamptz, reason text, position int, peak bigint not null default 50000,
 rounds int not null default 0, wins int not null default 0, losses int not null default 0,
 best bigint not null default 0, best_game text, last jsonb, reserved int not null default 0 check(reserved between 0 and 10000), pending jsonb, hidden int[]
);
create unique index on casino.sessions(player) where ended is null;
create index on casino.sessions(player,started desc);
create index on casino.sessions(expires) where ended is null;
create table casino.actors(player uuid primary key,ticket uuid default gen_random_uuid(),
 until_at timestamptz default now()+interval '10 minutes', window_at timestamptz default now(), calls int default 0);
create table casino.receipts(player uuid, key uuid, body jsonb not null, result jsonb,
 created timestamptz default now(),primary key(player,key));
create index on casino.receipts(created);
revoke all on all tables in schema casino from public,anon,authenticated;

create function public.casino_top(board text) returns table(nick text,value bigint)
language sql stable security definer set search_path='' as $$
 select nick,value from casino.scores where game=board order by value desc,seq limit 10
$$;

create function casino.rank(g text,origin uuid,n text,v bigint) returns int
language plpgsql set search_path='' as $$
declare pos int;
begin
 if v<=(case when g='general' then 50000 else 0 end) then return null; end if;
 perform 1 from casino.boards where game=g for update;
 select count(*)+1 into pos from casino.scores where game=g and value>=v;
 if pos>10 then return null; end if;
 insert into casino.scores(game,source,nick,value) values(g,origin,n,v) on conflict do nothing;
 if not found then return null; end if;
 delete from casino.scores where seq in (select seq from casino.scores where game=g order by value desc,seq offset 10);
 return pos;
end $$;

-- Use only the random first byte of a v4 UUID. Reject incomplete buckets.
create function casino.draw(size int) returns int language plpgsql set search_path='' as $$
declare x int;
begin
 if size not between 1 and 256 then raise exception 'Invalid size'; end if;
 loop
  x:=get_byte(uuid_send(gen_random_uuid()),0);
  if x<256-256%size then return x%size; end if;
 end loop;
end $$;
create function casino.dice(a int,b int,choice text,amount int) returns int
language sql immutable set search_path='' as $$
 select case when choice='seven' and a+b=7 then amount*6
 when (choice='low' and a+b<7) or (choice='high' and a+b>7) then amount*12/5 else 0 end
$$;

create function casino.finish(s casino.sessions,why text) returns casino.sessions
language plpgsql set search_path='' as $$
begin
 if s.pending is not null then
  declare original_expiry timestamptz:=s.expires;
  begin
   s:=casino.mine_end(s,false);
   s.expires:=original_expiry;
  end;
 end if;
 if s.ended is null then
  update casino.sessions set ended=case when why='idle' then s.expires else clock_timestamp() end,
   reason=why,position=casino.rank('general',s.id,s.nick,s.balance),rev=s.rev+1
   where id=s.id returning * into s;
 end if;
 return s;
end $$;

create function casino.settle(s casino.sessions,g text,amount int,gross int,outcome jsonb)
returns casino.sessions language plpgsql set search_path='' as $$
declare net int:=gross-amount; place int;
begin
 place:=casino.rank(g,gen_random_uuid(),s.nick,net);
 update casino.sessions set rev=rev+1,expires=clock_timestamp()+interval '30 minutes',
 balance=balance+net,peak=greatest(peak,balance+net),rounds=rounds+1,
 wins=wins+(net>0)::int,losses=losses+(net<0)::int,
 best_game=case when net>best then g else best_game end,best=greatest(best,net),
 last=outcome||jsonb_build_object('game',g,'amount',amount,'gross',gross,'net',net,'position',place)
 where id=s.id returning * into s;
 if s.balance<100 then s:=casino.finish(s,'empty'); end if;
 return s;
end $$;

create function casino.slots(x int[]) returns int language sql immutable set search_path='' as $$
 select case when x[1]=x[2] and x[2]=x[3] then (array[10,14,18,22,26,36])[x[1]+1]
 when x[1]=x[2] or x[2]=x[3] or x[1]=x[3] then 1 else 0 end
$$;
create function casino.plinko(slot int) returns int language sql immutable set search_path='' as $$
 select (array[1400,200,150,75,40,75,150,200,1400])[slot+1]
$$;
create function casino.mine_return(amount int,m int,k int) returns int language plpgsql immutable set search_path='' as $$
declare numerator bigint:=amount; denominator bigint:=1;
begin
 for i in 0..k-1 loop
  numerator:=numerator*(25-i);
  denominator:=denominator*(25-m-i);
 end loop;
 return numerator/denominator;
end $$;
create function casino.mine_end(s casino.sessions, lost boolean) returns casino.sessions
language plpgsql set search_path='' as $$
declare amount int:=s.reserved; result jsonb:=s.pending; gross int;
begin
 gross:=case when lost then 0 else (result->>'cash')::int end;
 if jsonb_array_length(result->'safe')>0 or lost then result:=result||jsonb_build_object('mines',s.hidden); end if;
 update casino.sessions set balance=balance+reserved,reserved=0,hidden=null,pending=null where id=s.id returning * into s;
 if jsonb_array_length(result->'safe')=0 and not lost then return s; end if;
 return casino.settle(s,'mines',amount,gross,result);
end $$;
create function casino.play(s casino.sessions,c jsonb) returns casino.sessions
language plpgsql set search_path='' as $$
declare a int; b int; amount int:=(c->>'amount')::int; choice text:=c->>'choice';
 x int[]; slot int; pool int[]; pick int;
begin
 if c->>'op'='mines' then
  pool:=array(select generate_series(0,24));
  x:='{}';
  for i in 1..(c->>'count')::int loop
   pick:=pool[casino.draw(array_length(pool,1))+1];
   x:=array_append(x,pick); pool:=array_remove(pool,pick);
  end loop;
  update casino.sessions set rev=rev+1,expires=clock_timestamp()+interval '30 min',hidden=x,
   balance=balance-amount,reserved=amount,pending=jsonb_build_object('count',c->'count','safe','[]'::jsonb,'cash',amount)
   where id=s.id returning * into s;
  return s;
 elsif c->>'op'='slots' then
  x:=array[casino.draw(6),casino.draw(6),casino.draw(6)];
  return casino.settle(s,'slots',amount,amount*casino.slots(x),jsonb_build_object('faces',x));
 elsif c->>'op'='plinko' then
  select array_agg(step),sum(step) into x,slot from (select casino.draw(2) step from generate_series(1,8)) path;
  return casino.settle(s,'plinko',amount,amount*casino.plinko(slot)/100,jsonb_build_object('faces',x,'slot',slot));
 end if;
 if c->>'op'<>'dice' or choice is null or choice not in ('low','seven','high') then raise exception 'INVALID'; end if;
 a:=1+casino.draw(6); b:=1+casino.draw(6);
 return casino.settle(s,'dice',amount,casino.dice(a,b,choice,amount),jsonb_build_object('faces',array[a,b],'choice',choice));
end $$;

create function public.casino_command(cmd jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); op text:=coalesce(cmd->>'op','current'); k uuid;
 s casino.sessions; actor casino.actors; r casino.receipts; nick text; amount int; err text; cell int; hits int;
 fields text[]:=array['op','key','id','rev'];
begin
 if u is null or cmd is null or jsonb_typeof(cmd)<>'object' or pg_column_size(cmd)>2048 then raise exception 'INVALID'; end if;
 insert into casino.actors(player) values(u) on conflict do nothing;
 select * into actor from casino.actors where player=u for update;
 if actor.window_at<=clock_timestamp()-interval '1 minute' then
  actor.window_at:=clock_timestamp(); actor.calls:=0;
 end if;
 if actor.calls>=120 then return jsonb_build_object('error','RATE_LIMITED'); end if;
 if actor.until_at<=clock_timestamp() then actor.ticket:=gen_random_uuid(); actor.until_at:=clock_timestamp()+interval '10 minutes'; end if;
 update casino.actors set calls=actor.calls+1,window_at=actor.window_at,ticket=actor.ticket,until_at=actor.until_at where player=u;
 if cmd<>'{}' then
  k:=(cmd->>'key')::uuid;
  if k is null then raise exception 'INVALID'; end if;
  select * into r from casino.receipts where player=u and key=k;
  if r.body<>cmd then return jsonb_build_object('error','CONFLICT'); end if;
 end if;
 select * into s from casino.sessions where player=u and (ended is null or ended>now()-interval '24 hours')
 order by ended desc,started desc limit 1 for update;
 if s.id is not null and s.ended is null and s.expires<=clock_timestamp() then s:=casino.finish(s,'idle'); end if;
 if k is not null and r.key is null then
  if op='start' then
   nick:=normalize(btrim(cmd->>'nick'),NFC);
   if cmd-array['op','key','ticket','nick']<>'{}' or jsonb_typeof(cmd->'nick') is distinct from 'string'
    or nick !~ '^[a-zA-Z0-9ÁÉÍÓÚÜÑáéíóúüñ _-]{1,24}$' then err:='INVALID_NICK';
   elsif s.id is null or s.ended is not null then
    if actor.ticket::text is distinct from cmd->>'ticket' then err:='STALE_REVISION';
    elsif not (select enabled from casino.boards where game='general') then err:='DISABLED';
    else
     insert into casino.sessions(player,nick) values(u,nick) returning * into s;
     update casino.actors set ticket=gen_random_uuid() where player=u;
    end if;
   end if;
  elsif s.id is null or s.id::text is distinct from cmd->>'id' or s.ended is not null then err:='SESSION_EXPIRED';
  elsif to_jsonb(s.rev) is distinct from cmd->'rev' then err:='STALE_REVISION';
  elsif s.pending is not null and op='finish' and cmd-fields='{}' then
   s:=casino.mine_end(s,false);
   s:=casino.finish(s,'manual');
  elsif s.pending is not null and op='cash' and cmd-fields='{}' and jsonb_array_length(s.pending->'safe')>0 then
   s:=casino.mine_end(s,false);
  elsif s.pending is not null and op='reveal' and cmd-(fields||array['cell'])='{}'
    and jsonb_typeof(cmd->'cell')='number' and cmd->>'cell' ~ '^([0-9]|1[0-9]|2[0-4])$' then
   cell:=(cmd->>'cell')::int;
   if s.pending->'safe' @> jsonb_build_array(cell) then err:='ALREADY_OPEN';
   elsif cell=any(s.hidden) then s:=casino.mine_end(s,true);
   else
    hits:=jsonb_array_length(s.pending->'safe')+1;
    update casino.sessions set rev=rev+1,expires=clock_timestamp()+interval '30 min',
     pending=pending||jsonb_build_object('safe',(pending->'safe')||jsonb_build_array(cell),
     'cash',casino.mine_return(reserved,(pending->>'count')::int,hits))
     where id=s.id returning * into s;
    if hits=8 then s:=casino.mine_end(s,false); end if;
   end if;
  elsif s.pending is not null and op<>'continue' then err:=case when op in ('reveal','cash') then 'INVALID' else 'ROUND_PENDING' end;
  elsif op in ('finish','continue') and cmd-fields='{}' then
   if op='finish' then s:=casino.finish(s,'manual');
   else update casino.sessions set expires=clock_timestamp()+interval '30 minutes',rev=rev+1 where id=s.id returning * into s; end if;
  elsif ((op='dice' and cmd-(fields||array['amount','choice'])='{}' and cmd->>'choice' in ('low','seven','high'))
   or (op='mines' and cmd-(fields||array['amount','count'])='{}' and cmd->'count' in ('3'::jsonb,'5'::jsonb,'8'::jsonb))
   or (op in ('slots','plinko') and cmd-(fields||array['amount'])='{}'))
   and jsonb_typeof(cmd->'amount')='number' and cmd->>'amount' ~ '^[1-9][0-9]{2,4}$' then
   amount:=(cmd->>'amount')::int;
   if amount>10000 or amount%100<>0 then err:='INVALID_AMOUNT';
   elsif amount>s.balance then err:='INSUFFICIENT_BALANCE';
   elsif not (select enabled from casino.boards where game=op) then err:='DISABLED';
   else s:=casino.play(s,cmd); end if;
  else err:='INVALID'; end if;
  if err is null then
   r.result:=jsonb_build_object('id',s.id,'rev',s.rev,'last',s.last);
   insert into casino.receipts(player,key,body,result) values(u,k,cmd,r.result);
  end if;
 end if;
 return jsonb_build_object('now',clock_timestamp(),'ticket',actor.ticket,'session',case when s.id is not null then to_jsonb(s)-'player'-'hidden' end,
 'receipt',r.result,'error',err);
end $$;

create function casino.sweep() returns void language plpgsql set search_path='' as $$
declare s casino.sessions;
begin
 for s in select * from casino.sessions where ended is null and expires<=now() order by id limit 50 for update skip locked loop
  perform casino.finish(s,'idle');
 end loop;
 delete from casino.receipts where ctid in (select ctid from casino.receipts where created<now()-interval '24 hours' limit 500);
 delete from casino.sessions where id in (select id from casino.sessions where ended<now()-interval '24 hours' limit 100);
 delete from casino.actors where player in (select player from casino.actors where window_at<now()-interval '24 hours' limit 100 for update skip locked);
end $$;
revoke all on all functions in schema casino from public,anon,authenticated;
revoke all on function public.casino_command(jsonb),public.casino_top(text) from public,anon,authenticated;
grant execute on function public.casino_command(jsonb) to authenticated;
grant execute on function public.casino_top(text) to anon,authenticated;
