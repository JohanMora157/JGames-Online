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
 best bigint not null default 0, best_game text, last jsonb, reserved int not null default 0 check(reserved between 0 and 2147483647), pending jsonb, hidden int[]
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
  if s.reserved<>0 or s.stack<>0 then raise exception 'UNSETTLED'; end if;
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
 update casino.sessions set rev=rev+1,expires=case when room is null then clock_timestamp()+interval '30 minutes' else expires end,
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

create function casino.roulette(bets jsonb,n int) returns int language plpgsql immutable set search_path='' as $$
declare red boolean:=n=any(array[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36]); b record; gross int:=0;
begin
 for b in select key,value::int amount from jsonb_each_text(bets) loop
  gross:=gross+b.amount*case
   when b.key=n::text then 36
   when n=0 then 0
   when b.key in ('d'||((n-1)/12+1),'c'||((n-1)%3+1)) then 3
   when b.key in (case when red then 'red' else 'black' end,case when n%2=0 then 'even' else 'odd' end,case when n<=18 then 'low' else 'high' end) then 2
   else 0 end;
 end loop;
 return gross;
end $$;
create function casino.total(bets jsonb) returns int language plpgsql immutable set search_path='' as $$
declare b record; total int:=0;
begin
 if jsonb_typeof(bets) is distinct from 'object' then return 0; end if;
 for b in select * from jsonb_each(bets) loop
  if b.key !~ '^(0|[1-9]|[12][0-9]|3[0-6]|[dc][123]|red|black|even|odd|low|high)$'
   or jsonb_typeof(b.value)<>'number' or b.value::text !~ '^[1-9][0-9]{0,2}00$' then return 0; end if;
  total:=total+b.value::int;
  if total>10000 then return 0; end if;
 end loop;
 return total;
end $$;
create table casino.rooms(
 code text primary key, game text not null references casino.boards,
 visibility text not null check(visibility in ('private','public','solo')),
 capacity int not null check(capacity between 1 and 6),
 rev int not null default 0, topic uuid not null default gen_random_uuid(),
 due timestamptz, phase text not null default 'waiting', result jsonb, engine jsonb
);
create index on casino.rooms(game,visibility,phase);
create index on casino.rooms(due) where due is not null;
alter table casino.sessions add column room text references casino.rooms,
 add column seat int check(seat between 1 and 6),add column closing text,
 add column wager jsonb,add column stack int not null default 0 check(stack>=0),
 add unique(room,seat);
revoke all on casino.rooms from public,anon,authenticated;

create function public.casino_tables(kind text, page_no int default 0)
returns table(code text,game text,capacity int,occupied int,phase text)
language sql stable security definer set search_path='' as $$
 select r.code,r.game,r.capacity,count(*)::int,r.phase from casino.rooms r join casino.sessions s on s.room=r.code
 where r.visibility='public' and r.game=kind group by r.code order by r.code limit 12 offset (least(1000,greatest(page_no,0))*12)
$$;
revoke all on function public.casino_tables(text,int) from public,anon,authenticated;
grant execute on function public.casino_tables(text,int) to anon,authenticated;

create function casino.room_view(s casino.sessions) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('game',r.game,'code',r.code,'phase',r.phase,'rev',r.rev,'due',r.due,
 'visibility',r.visibility,'topic',r.topic,'capacity',r.capacity,'result',r.result,
 'players',(select jsonb_agg(jsonb_build_object('nick',p.nick,'seat',p.seat,'ready',p.wager is not null,'stack',p.stack,'bet',p.wager->'bet','fold',p.wager->'fold') order by p.seat)
 from casino.sessions p where p.room=r.code))
 from casino.rooms r where r.code=s.room
$$;
create function casino.bump(roomcode text,rotate boolean default false) returns void language plpgsql set search_path='' as $$
begin
 update casino.rooms set rev=rev+1,topic=case when rotate then gen_random_uuid() else topic end where code=roomcode;

end $$;

create function casino.depart(s casino.sessions,why text) returns casino.sessions language plpgsql set search_path='' as $$
declare oldcode text:=s.room;
begin
 if s.reserved>0 or (s.wager?'cards' and exists(select from casino.rooms where code=s.room and phase='turn')) then
  update casino.sessions set closing=coalesce(closing,why),rev=rev+1 where id=s.id returning * into s;
  return s;
 end if;
 update casino.sessions set balance=balance+stack,stack=0,room=null,seat=null,closing=null,wager=null,rev=rev+1 where id=s.id returning * into s;
 if exists(select 1 from casino.sessions where room=oldcode) then perform casino.bump(oldcode,true);
 else delete from casino.rooms where code=oldcode; end if;
 if why in ('manual','idle') and s.ended is null then s:=casino.finish(s,why); end if;
 return s;
end $$;

create function casino.enter_room(s casino.sessions,c jsonb) returns casino.sessions language plpgsql set search_path='' as $$
declare t casino.rooms; kind text:=c->>'game'; vis text:=c->>'mode'; seatno int; alphabet text:='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
begin
 if vis='join' then
  select * into t from casino.rooms where code=c->>'code' and visibility<>'solo' for update;
  if not found then raise exception 'INVALID_CODE'; end if;
 else
  if kind is null or kind not in ('roulette','blackjack','poker') or vis not in ('private','public','quick','solo') or vis is null then raise exception 'INVALID'; end if;
  if vis='quick' then
   perform pg_advisory_xact_lock(hashtext('casino:'||kind));
   select * into t from casino.rooms r where visibility='public' and game=kind and phase='waiting'
    and (select count(*) from casino.sessions where room=r.code)<r.capacity order by code limit 1 for update;
   vis:='public';
  end if;
  if t.code is null then
   insert into casino.rooms(code,game,visibility,capacity)
   values((select string_agg(substr(alphabet,1+casino.draw(length(alphabet)),1),'') from generate_series(1,8)),kind,vis,case when vis='solo' then 1 when kind='blackjack' then 4 else 6 end) returning * into t;
  end if;
 end if;
 if not (select enabled from casino.boards where game=t.game) then raise exception 'DISABLED'; end if;
 select n into seatno from generate_series(1,t.capacity) n where not exists(select from casino.sessions where room=t.code and seat=n) order by n limit 1;
 if seatno is null then raise exception 'TABLE_FULL'; end if;
 if t.phase<>'waiting' then raise exception 'ROUND_PENDING'; end if;
 update casino.sessions set seat=seatno,room=t.code,rev=rev+1,expires=clock_timestamp()+interval '30 minutes' where id=s.id returning * into s;
 perform casino.bump(t.code,true);
 return s;
end $$;

create function casino.deck() returns int[] language plpgsql set search_path='' as $$
declare cards int[]:=array(select generate_series(0,51)); tmp int; j int;
begin
 for i in reverse 52..2 loop
  j:=casino.draw(i)+1;
  tmp:=cards[i];cards[i]:=cards[j];cards[j]:=tmp;
 end loop;
 return cards;
end $$;
create function casino.points(cards jsonb) returns int language sql immutable set search_path='' as $$
 with v as (select least(value::int%13+1,10) rank from jsonb_array_elements_text(cards))
 select coalesce(sum(rank)::int,0)+case when bool_or(rank=1) and sum(rank)<=11 then 10 else 0 end from v
$$;
create function casino.bj_pay(cards jsonb,dealer jsonb,amount int,split boolean) returns int language sql immutable set search_path='' as $$
 with v as (select casino.points(cards) p,casino.points(dealer) d),
 n as (select *,p=21 and jsonb_array_length(cards)=2 and not split natural_win,d=21 and jsonb_array_length(dealer)=2 dealer_win from v)
 select case when p>21 then 0 when dealer_win then case when natural_win then amount else 0 end
 when natural_win then amount*5/2 when d>21 or p>d then amount*2 when p=d then amount else 0 end from n
$$;
create function casino.blackjack(code_in text,actor uuid,action text) returns void language plpgsql set search_path='' as $$
declare
 t casino.rooms; s casino.sessions; d jsonb; shoe jsonb; hands jsonb; h jsonb; cards jsonb;
 current_hand int; turn_no int; stake int; gross int; unit int; split boolean; cmd text:=action;
begin
 select * into t from casino.rooms where code=code_in for update;
 if t.phase='betting' then
  shoe:=to_jsonb(casino.deck());
  d:=jsonb_build_array(shoe->0,shoe->1);shoe:=shoe-0-0;
  for s in select * from casino.sessions where room=t.code and wager is not null order by seat loop
   cards:=jsonb_build_array(shoe->0,shoe->1);shoe:=shoe-0-0;
   hands:=jsonb_build_array(jsonb_build_object('cards',cards,'amount',s.reserved,'done',casino.points(cards)=21 or casino.points(d)=21));
   update casino.sessions set wager=jsonb_build_object('hands',hands,'index',0),rev=rev+1 where id=s.id;
  end loop;
 else
  shoe:=t.engine->'shoe'; d:=t.engine->'dealer';
  select * into s from casino.sessions where room=t.code and seat=(t.result->>'turn')::int;
  if actor is not null and s.id<>actor then raise exception 'NOT_YOUR_TURN'; end if;
  current_hand:=(s.wager->>'index')::int; hands:=s.wager->'hands';
  h:=hands->current_hand; cards:=h->'cards'; unit:=(h->>'amount')::int;
  if cmd in ('double','split') then
   if jsonb_array_length(cards)<>2 or unit>s.balance or s.reserved+unit>10000 then raise exception 'INSUFFICIENT_BALANCE'; end if;
   update casino.sessions set balance=balance-unit,reserved=reserved+unit where id=s.id;
  end if;
  if cmd='split' then
   if jsonb_array_length(hands)<>1 or (cards->>0)::int%13<>(cards->>1)::int%13 then raise exception 'INVALID'; end if;
   hands:='[]';
   for i in 0..1 loop
    h:=jsonb_build_array(cards->i,shoe->0);shoe:=shoe-0;
    hands:=hands||jsonb_build_array(jsonb_build_object('cards',h,'amount',unit,'done',(cards->>0)::int%13=0 or casino.points(h)>=21));
   end loop;
  elsif cmd in ('hit','double','stand') then
   if cmd<>'stand' then cards:=cards||jsonb_build_array(shoe->0);shoe:=shoe-0;end if;
   h:=jsonb_build_object('cards',cards,'amount',case when cmd='double' then unit*2 else unit end,'done',cmd<>'hit' or casino.points(cards)>=21);
   hands:=jsonb_set(hands,array[current_hand::text],h);
  else raise exception 'INVALID'; end if;
  update casino.sessions set wager=jsonb_build_object('hands',hands,'index',current_hand),rev=rev+1,
   expires=case when actor is null then expires else clock_timestamp()+interval '30 min' end where id=s.id;
 end if;
 for s in select * from casino.sessions where room=t.code and wager is not null and closing is null order by seat loop
  hands:=s.wager->'hands';
  for i in 0..jsonb_array_length(hands)-1 loop
   if not (hands->i->>'done')::boolean then
    update casino.sessions set wager=jsonb_set(wager,'{index}',to_jsonb(i)) where id=s.id;
    turn_no:=s.seat;
    exit;
   end if;
  end loop;
  exit when turn_no is not null;
 end loop;
 if turn_no is not null then
  update casino.rooms set phase='turn',due=clock_timestamp()+interval '20 seconds',
   engine=jsonb_build_object('shoe',shoe,'dealer',d),result=jsonb_build_object('dealer',jsonb_build_array(d->0),'turn',turn_no) where code=t.code;
 else
  while casino.points(d)<17 loop d:=d||jsonb_build_array(shoe->0);shoe:=shoe-0; end loop;
  for s in select * from casino.sessions where room=t.code and wager is not null order by seat loop
   hands:=s.wager->'hands'; stake:=s.reserved; gross:=0; split:=jsonb_array_length(hands)>1;
   for h in select value from jsonb_array_elements(hands) loop
    gross:=gross+casino.bj_pay(h->'cards',d,(h->>'amount')::int,split);
   end loop;
   update casino.sessions set balance=balance+reserved,reserved=0,wager=null where id=s.id returning * into s;
   s:=casino.settle(s,'blackjack',stake,gross,jsonb_build_object('hands',hands,'dealer',d));
   if s.closing is not null or s.ended is not null or t.visibility='solo' then perform casino.depart(s,coalesce(s.closing,'leave')); end if;
  end loop;
  update casino.rooms set phase='waiting',due=null,engine=null,result=jsonb_build_object('dealer',d) where code=t.code;
 end if;
 perform casino.bump(t.code);
end $$;

create function casino.five(cards int[]) returns int[] language plpgsql immutable set search_path='' as $$
declare ranks int[]; freq int[]; flush boolean; high int:=0; category int;
begin
 select array_agg(r order by f desc,r desc),array_agg(f order by f desc,r desc) into ranks,freq from
 (select case when c%13=0 then 14 else c%13+1 end r,count(*)::int f from unnest(cards) c group by 1) v;
 select count(distinct c/13)=1 into flush from unnest(cards) c;
 if ranks=array[14,5,4,3,2] then high:=5;
 elsif cardinality(ranks)=5 and ranks[1]-ranks[5]=4 then high:=ranks[1]; end if;
 if high>0 then return array[case when flush then 8 else 4 end,high]; end if;
 category:=case when freq[1]=4 then 7 when freq[1]=3 and freq[2]=2 then 6 when flush then 5
  when freq[1]=3 then 3 when freq[1]=2 and freq[2]=2 then 2 when freq[1]=2 then 1 else 0 end;
 return array[category]||ranks;
end $$;
create function casino.seven(cards int[]) returns int[] language sql immutable set search_path='' as $$
 select casino.five(array[ cards[a],cards[b],cards[c],cards[d],cards[e] ]) score
 from generate_series(1,3) a,generate_series(a+1,4) b,generate_series(b+1,5) c,
 generate_series(c+1,6) d,generate_series(d+1,7) e order by score desc limit 1
$$;
-- Layers include folded contributions. A sole top contributor gets unmatched chips back.
create function casino.pots(paid int[],scores jsonb,button int) returns int[] language plpgsql immutable set search_path='' as $$
declare prize int[]:=array_fill(0,array[6]); level int; prev int:=0; pot int; winners int[]; best int[]; rank int[]; i int; j int;
begin
 for level in select distinct x from unnest(paid) x where x>0 order by x loop
  pot:=0;best:=null;winners:='{}';
  for j in 0..5 loop
   i:=(button+j)%6+1;
   if paid[i]<level then continue; end if;
   pot:=pot+level-prev;
   rank:=array(select value::int from jsonb_array_elements_text(scores->i::text));
   if best is null or rank>best then best:=rank;winners:=array[i];
   elsif rank=best then winners:=array_append(winners,i);end if;
  end loop;
  for j in 1..cardinality(winners) loop
   i:=winners[j];prize[i]:=prize[i]+pot/cardinality(winners)+(j<=pot%cardinality(winners))::int;
  end loop;
  prev:=level;
 end loop;
 return prize;
end $$;
create function casino.showdown(t casino.rooms,community jsonb,button int) returns void language plpgsql set search_path='' as $$
declare s casino.sessions; scores jsonb:='{}'; paid int[]:=array_fill(0,array[6]); prize int[]; shown jsonb:='{}';
 cards int[]; stake int; net int; place int; summary jsonb;
begin
 for s in select * from casino.sessions where room=t.code and wager is not null order by seat loop
  paid[s.seat]:=s.reserved;
  if not (s.wager->>'fold')::boolean then
   cards:=array(select value::int from jsonb_array_elements_text(community||(s.wager->'cards')));
   scores:=scores||jsonb_build_object(s.seat::text,case when cardinality(cards)=7 then casino.seven(cards) else array[0] end);
   shown:=shown||jsonb_build_object(s.seat::text,s.wager->'cards');
  end if;
 end loop;
 if (select count(*) from jsonb_object_keys(shown))<2 then shown:='{}'; end if;
 prize:=casino.pots(paid,scores,button);
 if (select sum(v) from unnest(prize) v)<>(select sum(v) from unnest(paid) v) then raise exception 'CHIP_MISMATCH'; end if;
 summary:=jsonb_build_object('board',community,'button',button,'shown',shown,'prizes',prize,'paid',paid);
 for s in select * from casino.sessions where room=t.code and wager is not null order by seat loop
  stake:=s.reserved; net:=prize[s.seat]-stake;
  place:=casino.rank('poker',gen_random_uuid(),s.nick,net);
  update casino.sessions set stack=stack+prize[seat],reserved=0,rev=rev+1,rounds=rounds+1,
   peak=greatest(peak,balance+stack+prize[seat]),wins=wins+(net>0)::int,losses=losses+(net<0)::int,
   best_game=case when net>best then 'poker' else best_game end,best=greatest(best,net),
   last=jsonb_build_object('game','poker','amount',stake,'gross',prize[seat],'net',net,'position',place,'cards',wager->'cards'),wager=null
   where id=s.id returning * into s;
  if s.closing is not null or s.stack=0 then
   s:=casino.depart(s,coalesce(s.closing,'leave'));
   if s.balance<100 then perform casino.finish(s,'empty'); end if;
  end if;
 end loop;
 update casino.rooms set due=null,phase='waiting',engine=null,result=summary where code=t.code;
 perform casino.bump(t.code);
end $$;
create function casino.holdem(code_in text,actor uuid,move text,target int) returns void language plpgsql set search_path='' as $$
declare
 t casino.rooms; s casino.sessions; community jsonb; shoe jsonb; round_state jsonb;
 button int; small int; big int; cursor_no int; street int; price int; inc int; active int; live int; payment int;
 previous int; can_raise boolean; oldprice int; left_to_call int; eligible int;
begin
 select * into t from casino.rooms where code=code_in for update;
 if t.phase='waiting' then
  select count(*) into active from casino.sessions where room=t.code and wager is not null;
  if active<2 then raise exception 'NO_QUORUM'; end if;
  select seat into button from casino.sessions where room=t.code and wager is not null
   order by (seat-coalesce((t.result->>'button')::int,0)+5)%6 limit 1;
  select seat into small from casino.sessions where room=t.code and wager is not null order by (seat-button+5)%6 limit 1;
  if active=2 then small:=button;end if;
  select seat into big from casino.sessions where room=t.code and wager is not null order by (seat-small+5)%6 limit 1;
  shoe:=to_jsonb(casino.deck());community:='[]';price:=100;inc:=100;cursor_no:=big;street:=0;
  for s in select * from casino.sessions where room=t.code and wager is not null order by (seat-button+5)%6 loop
   payment:=least(s.stack,case when s.seat=small then 50 when s.seat=big then 100 else 0 end);
   update casino.sessions set stack=stack-payment,reserved=payment,rev=rev+1,
    wager=jsonb_build_object('cards',jsonb_build_array(shoe->0,shoe->1),'fold',false,'bet',payment,'acted',false)
    where id=s.id;
   shoe:=shoe-0-0;
  end loop;
 else
  round_state:=t.result; community:=round_state->'board';shoe:=t.engine->'shoe';
  cursor_no:=(round_state->>'turn')::int;button:=(round_state->>'button')::int;street:=(round_state->>'street')::int;
  price:=(round_state->>'price')::int;inc:=(round_state->>'inc')::int;
  small:=(round_state->>'small')::int;big:=(round_state->>'big')::int;
  select * into s from casino.sessions where room=t.code and seat=cursor_no;
  if actor is not null and actor<>s.id then raise exception 'NOT_YOUR_TURN'; end if;
  previous:=(s.wager->>'bet')::int;oldprice:=price;left_to_call:=price-previous;
  if actor is null then move:=case when left_to_call=0 then 'check' else 'fold' end; end if;
  can_raise:=(round_state->>'raise')::boolean;
  payment:=0;
  if move='check' and left_to_call<>0 then raise exception 'INVALID';
  elsif move='call' and left_to_call>0 then payment:=least(s.stack,left_to_call);
  elsif move in ('raise','allin') then
   if move='allin' then target:=previous+s.stack; end if;
   if target is null or target>previous+s.stack or target<=previous
    or (target>price and (not can_raise or (target<price+inc and target<>previous+s.stack)))
    or (target<=price and move<>'allin') then raise exception 'INVALID'; end if;
   payment:=target-previous;
   price:=greatest(price,target);inc:=greatest(inc,price-oldprice);
  elsif move not in ('fold','check') or move is null then raise exception 'INVALID'; end if;
  update casino.sessions set stack=stack-payment,reserved=reserved+payment,rev=rev+1,
   closing=case when actor is null then coalesce(closing,'leave') else closing end,
   expires=case when actor is null then expires else clock_timestamp()+interval '30 minutes' end,
   wager=wager||jsonb_build_object('fold',move='fold','bet',previous+payment,'acted',true,'reopen',price+inc)
   where id=s.id;
 end if;
 loop
  select count(*),count(*) filter(where stack>0) into live,eligible from casino.sessions
   where room=t.code and wager->>'fold'='false';
  if live<=1 then exit; end if;
  select * into s from casino.sessions where room=t.code and wager->>'fold'='false' and stack>0
   and ((wager->>'bet')::int<price or (eligible>1 and wager->>'acted'='false'))
   order by (seat-cursor_no+5)%6 limit 1;
  if found then
   previous:=(s.wager->>'bet')::int;
   can_raise:=eligible>1 and (s.wager->>'acted'='false' or price>=(s.wager->>'reopen')::int);
   round_state:=jsonb_build_object('button',button,'small',small,'big',big,'board',community,'turn',s.seat,'street',street,'price',price,'inc',inc,
    'raise',can_raise,'call',price-previous,'max',s.stack+previous,'min',price+inc,
    'pot',(select sum(reserved) from casino.sessions where room=t.code));
   update casino.rooms set phase='turn',due=clock_timestamp()+interval '25 seconds',engine=jsonb_build_object('shoe',shoe),result=round_state where code=t.code;
   perform casino.bump(t.code);
   return;
  end if;
  exit when street=3;
  street:=street+1;cursor_no:=button;price:=0;inc:=100;shoe:=shoe-0;
  for i in 1..(case when street=1 then 3 else 1 end) loop
   community:=community||jsonb_build_array(shoe->0);shoe:=shoe-0;
  end loop;
  update casino.sessions set wager=wager||'{"bet":0,"acted":false}'::jsonb where room=t.code and wager is not null;
 end loop;
 perform casino.showdown(t,community,button);
end $$;
create function casino.advance(roomcode text) returns void language plpgsql set search_path='' as $$
declare t casino.rooms; s casino.sessions; n int; prize int; stake int; bets jsonb;
begin
 select * into t from casino.rooms where code=roomcode for update;
 if t.due is null or t.due>clock_timestamp() then return; end if;
 perform 1 from casino.sessions where room=t.code order by id for update;
 if t.game='poker' then perform casino.holdem(t.code,null,null,null);
 elsif t.game='blackjack' then perform casino.blackjack(t.code,null,'stand');
 elsif t.game='roulette' then
  n:=casino.draw(37);
  for s in select * from casino.sessions where room=t.code and wager is not null order by seat loop
   bets:=s.wager; stake:=s.reserved; prize:=casino.roulette(bets,n);
   update casino.sessions set balance=balance+reserved,reserved=0,wager=null where id=s.id returning * into s;
   s:=casino.settle(s,t.game,stake,prize,jsonb_build_object('number',n,'bets',bets));
   if s.closing is not null or s.ended is not null then perform casino.depart(s,coalesce(s.closing,'leave')); end if;
  end loop;
  update casino.rooms set phase='waiting',due=null,result=jsonb_build_object('number',n) where code=t.code;
  perform casino.bump(t.code);
 end if;
end $$;
create function public.casino_command(cmd jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 u uuid:=auth.uid(); op text:=coalesce(cmd->>'op','current'); k uuid;
 s casino.sessions; actor casino.actors; r casino.receipts; nick text; amount int; err text; cell int; hits int;
 current_room text; fields text[]:=array['op','key','id','rev'];
begin
 if u is null or cmd is null or jsonb_typeof(cmd)<>'object' or octet_length(cmd::text)>2048 then raise exception 'INVALID'; end if;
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
 select room into current_room from casino.sessions where player=u and ended is null;
 if current_room is not null then perform casino.advance(current_room); end if;
 select * into s from casino.sessions where player=u and (ended is null or ended>now()-interval '24 hours')
 order by ended desc,started desc limit 1 for update;
 if s.id is not null and s.ended is null and s.expires<=clock_timestamp() then
  if s.room is null then s:=casino.finish(s,'idle'); elsif s.closing is null then s:=casino.depart(s,'idle'); end if;
 end if;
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
  elsif s.closing is not null then err:='ROUND_PENDING';
  elsif s.room is not null and op in ('finish','leave') and cmd-fields='{}' then
   s:=casino.depart(s,case when op='finish' then 'manual' else 'leave' end);
  elsif s.room is null and s.pending is null and op='enter' and cmd->>'mode'<>'solo'
    and cmd-(fields||array['game','mode','code'])='{}' then
   begin s:=casino.enter_room(s,cmd);
   exception when raise_exception then err:=sqlerrm; end;
  elsif op='buy' and cmd-(fields||array['amount','tableRev'])='{}' and s.wager is null
   and jsonb_typeof(cmd->'amount')='number' and cmd->>'amount' ~ '^(0|[1-9][0-9]00|10000)$'
   and exists(select from casino.rooms where code=s.room and game='poker' and phase='waiting' and to_jsonb(rev)=cmd->'tableRev') then
   amount:=(cmd->>'amount')::int;
   if amount>s.balance or (amount=0)<>(s.stack>0) then err:='INSUFFICIENT_BALANCE';
   elsif not (select enabled from casino.boards where game='poker') then err:='DISABLED';
   else
    update casino.sessions set balance=balance-amount,stack=stack+amount,rev=rev+1,wager='{}',expires=clock_timestamp()+interval '30 minutes'
     where id=s.id returning * into s;
    if (select count(*)>=2 and bool_and(wager is not null) from casino.sessions where room=s.room) then
     perform casino.holdem(s.room,null,null,null);
     select * into s from casino.sessions where id=s.id;
    else perform casino.bump(s.room); end if;
   end if;
  elsif op='poker' and cmd-(fields||array['move','tableRev','raiseTo'])='{}'
    and (not cmd?'raiseTo' or (jsonb_typeof(cmd->'raiseTo')='number' and cmd->>'raiseTo' ~ '^[1-9][0-9]{0,7}$'))
    and exists(select from casino.rooms where code=s.room and game='poker' and phase='turn' and to_jsonb(rev)=cmd->'tableRev') then
   begin
    perform casino.holdem(s.room,s.id,cmd->>'move',(cmd->>'raiseTo')::int);
    select * into s from casino.sessions where id=s.id;
   exception when raise_exception then err:=sqlerrm; end;
  elsif op='blackjack' and s.pending is null and s.wager is null and cmd-(fields||array['amount','tableRev'])='{}'
    and jsonb_typeof(cmd->'amount')='number' and cmd->>'amount' ~ '^([1-9]|1[0-9]|2[0-5])00$' then
   amount:=(cmd->>'amount')::int;
   if amount>s.balance then err:='INSUFFICIENT_BALANCE';
   elsif not (select enabled from casino.boards where game='blackjack') then err:='DISABLED';
   elsif s.room is not null and not exists(select from casino.rooms where code=s.room and game='blackjack' and phase in ('waiting','betting') and to_jsonb(rev)=cmd->'tableRev') then err:='STALE_REVISION';
   elsif s.room is not null and (select count(*) from casino.sessions where room=s.room)<2 then err:='NO_QUORUM';
   elsif s.room is null and cmd?'tableRev' then err:='STALE_REVISION';
   else
    if s.room is null then s:=casino.enter_room(s,'{"game":"blackjack","mode":"solo"}'); end if;
    update casino.rooms set phase='betting',due=coalesce(due,clock_timestamp()+interval '20 seconds'),result=null where code=s.room;
    update casino.sessions set rev=rev+1,wager='{}',balance=balance-amount,reserved=amount,expires=clock_timestamp()+interval '30 minutes'
     where id=s.id returning * into s;
    if not exists(select from casino.sessions where room=s.room and wager is null) then
     perform casino.blackjack(s.room,null,'deal');
     select * into s from casino.sessions where id=s.id;
    else perform casino.bump(s.room); end if;
   end if;
  elsif op='card' and cmd-(fields||array['move','tableRev'])='{}' and cmd->>'move' in ('stand','hit','split','double')
   and exists(select from casino.rooms where code=s.room and game='blackjack' and phase='turn' and to_jsonb(rev)=cmd->'tableRev') then
   begin
    perform casino.blackjack(s.room,s.id,cmd->>'move');
    select * into s from casino.sessions where id=s.id;
   exception when raise_exception then err:=sqlerrm; end;
  elsif op='roulette' and s.pending is null and cmd-(fields||array['bets','tableRev'])='{}' then
   amount:=casino.total(cmd->'bets');
   if amount=0 then err:='INVALID_AMOUNT';
   elsif amount>s.balance then err:='INSUFFICIENT_BALANCE';
   elsif not (select enabled from casino.boards where game='roulette') then err:='DISABLED';
   elsif s.room is null and not cmd?'tableRev' then
    cell:=casino.draw(37);
    s:=casino.settle(s,'roulette',amount,casino.roulette(cmd->'bets',cell),jsonb_build_object('number',cell,'bets',cmd->'bets'));
   elsif s.room is null or s.wager is not null or not exists(select 1 from casino.rooms where code=s.room and game='roulette' and to_jsonb(rev)=cmd->'tableRev') then err:='STALE_REVISION';
   elsif (select count(*) from casino.sessions where room=s.room)<2 then err:='NO_QUORUM';
   else
    update casino.rooms set phase='betting',due=coalesce(due,clock_timestamp()+interval '20 seconds') where code=s.room;
    update casino.sessions set rev=rev+1,wager=cmd->'bets',balance=balance-amount,reserved=amount,expires=clock_timestamp()+interval '30 minutes'
    where id=s.id returning * into s;
    perform casino.bump(s.room);
   end if;
  elsif s.room is not null and op<>'continue' then err:='ROUND_PENDING';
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
 return jsonb_build_object('now',clock_timestamp(),'ticket',actor.ticket,'session',case when s.id is not null then jsonb_build_object(
 'id',s.id,'nick',s.nick,'rev',s.rev,'balance',s.balance,'reserved',s.reserved,'stack',s.stack,
 'started',s.started,'expires',s.expires,'ended',s.ended,'reason',s.reason,'position',s.position,
 'peak',s.peak,'rounds',s.rounds,'wins',s.wins,'losses',s.losses,'best',s.best,'best_game',s.best_game,
 'last',s.last,'pending',s.pending,'seat',s.seat,'room',s.room,'closing',s.closing,
 'wager',s.wager,'table',casino.room_view(s)) end,
 'receipt',r.result,'error',err);
end $$;

create function casino.sweep() returns void language plpgsql set search_path='' as $$
declare s casino.sessions; t casino.rooms;
begin
 for t in select * from casino.rooms where due<=now() or exists(select from casino.sessions where room=code and expires<=now()) order by code limit 25 for update skip locked loop
  perform casino.advance(t.code);
  for s in select * from casino.sessions where room=t.code and closing is null and expires<=now() order by id for update loop
   perform casino.depart(s,'idle');
  end loop;
 end loop;
 for s in select * from casino.sessions where room is null and ended is null and expires<=now() order by id limit 50 for update skip locked loop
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

alter table casino.sessions enable row level security;
alter table casino.receipts enable row level security;
alter table casino.actors enable row level security;
alter table casino.scores enable row level security;
alter table casino.boards enable row level security;
alter table casino.rooms enable row level security;
