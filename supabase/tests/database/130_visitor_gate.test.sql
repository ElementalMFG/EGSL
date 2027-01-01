-- One visitor who tries passwords over many addresses (sign-in and accounts, 006, FR-028).
begin;
\ir support/sign_in.psql
select plan(20);

insert into auth.users (id, email, email_confirmed_at, aud, role, instance_id)
values ('00000000-0000-4000-8000-000000001301', 'ann-130@example.test', now(), 'authenticated', 'authenticated',
        '00000000-0000-0000-0000-000000000000');
insert into public.browser_marks (mark_hash, user_id)
values (sha256('ann'), '00000000-0000-4000-8000-000000001301');

-- One try. Called alone within `do`, as a bare "ok" in the output would be read as a test. `result` null leaves it open.
create function pg_temp.try(address text, strict boolean, visitor inet default '198.51.100.1', mark text default null,
                            kind text default 'password', result text default 'wrong') returns text
language plpgsql as $$
declare
  ann constant uuid := '00000000-0000-4000-8000-000000001301';
  gate record;
begin
  select * into gate from public.sign_in_gate(kind, sha256(address::bytea), case when address = 'ann' then ann end,
    visitor, sha256(mark::bytea), strict);
  if gate.decision = 'ok' and result is not null then
    perform public.sign_in_result(gate.event_id, result, case when result = 'ok' then ann end, 'test', null);
  end if;
  return gate.decision;
end;
$$;
create function pg_temp.start_over() returns void language sql as $$
  delete from public.sign_in_events; delete from public.jobs $$;

select pg_temp.start_over();
select is((select string_agg(pg_temp.try('a' || n, true), ',' order by n) from generate_series(1, 9) n),
  'ok,ok,ok,ok,ok,ok,ok,ok,ok', 'nine wrong passwords for nine addresses');
select is(pg_temp.try('a10', true), 'ok', 'the tenth is still looked at');
select is(pg_temp.try('a11', true), 'paused_visitor', 'the eleventh is not');
select is(pg_temp.try('ann', true), 'paused_visitor', 'nor is one for an address with an account');
select is((select count(*) from public.jobs where kind = 'pause_notice'), 0::bigint, 'whose person hears nothing of it');
select is(pg_temp.try('a11', null), 'paused_visitor', 'not knowing counts as not passed');
select is(pg_temp.try('a12', false), 'ok', 'with a passed check it is looked at');
select is(pg_temp.try('a13', true, '198.51.100.2'), 'ok', 'another visitor is free');
select is(pg_temp.try('a13', true, kind => 'code'), 'ok', 'and so is a code from an email');
select is(pg_temp.try('ann', true, mark => 'ann'), 'ok', 'and the marked browser of the person');
select is(pg_temp.try('a14', true, mark => 'ann'), 'paused_visitor', 'but not for another address');

update public.sign_in_events set at = at - interval '1 hour';
select is(pg_temp.try('a15', true), 'ok', 'after an hour it is over');

select pg_temp.start_over();
do $$ begin perform pg_temp.try('a' || n, true, result => null) from generate_series(1, 10) n; end $$;
select is(pg_temp.try('a11', true), 'paused_visitor', 'open tries count as wrong');

select pg_temp.start_over();
do $$ begin perform pg_temp.try('a' || n, true, result => 'refused') from generate_series(1, 10) n; end $$;
do $$ begin perform pg_temp.try('ann', true, result => 'ok') from generate_series(1, 2) n; end $$;
do $$ begin perform pg_temp.try('a' || n, true, kind => 'code') from generate_series(1, 10) n; end $$;
select is(pg_temp.try('a11', true), 'ok', 'faults, successes and codes do not count');

-- The limit for one address is as before, with a passed check too.
select pg_temp.start_over();
do $$ begin perform pg_temp.try('ann', false) from generate_series(1, 5) n; end $$;
select is(pg_temp.try('ann', false), 'paused', 'five wrong ones for one address pause it also after a passed check');
select is((select count(*) from public.jobs where kind = 'pause_notice'), 1::bigint, 'and its person is told');

-- The answer to a paused visitor tells nothing about the address, also when that one is paused itself.
do $$ begin perform pg_temp.try('a' || n, false) from generate_series(1, 5) n; end $$;
select is(pg_temp.try('ann', true) || ' ' || pg_temp.try('a11', true), 'paused_visitor paused_visitor',
  'an address with a pause of its own gets the same answer');
select is((select string_agg(distinct result, ',') from public.sign_in_events where result not in ('wrong')), 'paused',
  'which the history calls a pause');

set local enable_seqscan = off;
create function pg_temp.plan_of(query text) returns text language plpgsql as $$
declare line text; lines text := '';
begin
  for line in execute 'explain ' || query loop lines := lines || line; end loop;
  return lines;
end;
$$;
select ok(pg_temp.plan_of($$ select count(*) from public.sign_in_events e where e.ip = '198.51.100.1'
  and e.kind = 'password' and e.result in ('open', 'wrong') and e.at > now() $$) like '%sign_in_events_wrong_visitor%',
  'the count has its index');
select ok(pg_temp.plan_of($$ select id from public.sign_in_events e where e.ip = '198.51.100.1'
  and e.kind = 'email_request' and e.at > now() limit 3 $$) like '%sign_in_events_email_visitor%',
  'and so do the emails that one visitor asked for');

select * from finish();
rollback;
