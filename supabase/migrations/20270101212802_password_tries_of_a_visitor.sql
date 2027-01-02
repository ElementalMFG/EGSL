-- Sign-in and accounts (006): one visitor cannot try passwords over many addresses (FR-028). Ten wrong ones in an
-- hour, over all addresses together, pause the password for a visitor who has not passed the check against robots.
-- A browser with the person's own mark is exempt, and the other ways of signing in stay open.

-- For that count.
create index sign_in_events_wrong_visitor on public.sign_in_events (ip, at)
  where kind = 'password' and result in ('open', 'wrong');

-- A new argument makes another function, and two of them could not be told apart.
drop function public.sign_in_gate(text, bytea, uuid, inet, bytea);

-- As before, with `p_strict`: a password of a visitor who has not passed the check. Null counts as strict.
create function public.sign_in_gate(
  p_kind text,
  p_address_hash bytea,
  p_user_id uuid,
  p_ip inet,
  p_mark_hash bytea,
  p_strict boolean default false
) returns table (decision text, event_id bigint)
language plpgsql
security definer
set search_path = ''
as $$
declare
  event public.sign_in_events;
  paused boolean;
  too_many_addresses boolean := false;
begin
  if p_kind = 'email_request'
     or (p_kind in ('password', 'code') and p_address_hash is null)
     or (p_kind in ('app_code', 'setup_code') and p_user_id is null) then
    raise exception 'a try needs its address or its person, and an email request has email_gate()'
      using errcode = '22023';
  end if;

  -- One at a time for one address or person, or tries at the same moment would not see each other.
  -- Without either there is nothing to count: null takes no lock.
  perform pg_advisory_xact_lock(hashtextextended(
    case when p_kind in ('app_code', 'setup_code') then 'sign_in:person:' || p_user_id
         else 'sign_in:address:' || encode(p_address_hash, 'hex') end, 0));
  event.kind := p_kind;
  event.user_id := p_user_id;
  event.address_hash := p_address_hash;
  event.ip := p_ip;
  -- These two may give a mark of an app code. forget_browsers() must see their event, or come first.
  if p_kind in ('app_code', 'password_set') and p_user_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('sign_in:marks:' || p_user_id, 0));
  end if;
  select m.mark_hash, m.by_app_code into event.mark_hash, event.by_app_code
    from public.browser_marks m
   where m.mark_hash = p_mark_hash and m.user_id = p_user_id
     and (m.by_app_code or p_kind not in ('app_code', 'setup_code'));
  event.by_app_code := p_kind = 'app_code' or (p_kind = 'password_set' and coalesce(event.by_app_code, false));

  -- Without the person's mark, one visitor at a time too, or tries for many addresses at the same moment would
  -- not see each other. Always after the lock of the address, so two visitors never wait for each other.
  if p_kind = 'password' and p_strict is not false and event.mark_hash is null then
    perform pg_advisory_xact_lock(hashtextextended('sign_in:visitor:' || p_ip, 0));
    select count(*) >= 10 into too_many_addresses
      from public.sign_in_events e
     where e.ip = p_ip and e.kind = 'password' and e.result in ('open', 'wrong') and e.mark_hash is null
       and e.at > clock_timestamp() - interval '1 hour';
  end if;
  -- Not now(), which is the time before the waits.
  event.at := clock_timestamp();
  paused := public.sign_in_is_paused(event, event.at);
  event.result := case when paused or too_many_addresses then 'paused' else 'open' end;

  insert into public.sign_in_events (at, kind, result, user_id, address_hash, ip, mark_hash, by_app_code)
  values (event.at, event.kind, event.result, event.user_id, event.address_hash, event.ip, event.mark_hash,
          event.by_app_code)
  returning id into event.id;

  -- Who tries many addresses is no danger to this one, and must not have emails sent to all of them.
  if paused then
    perform public.tell_about_pause(event, event.at);
  end if;
  return query select case event.result when 'paused' then 'paused' else 'ok' end, event.id;
end;
$$;

comment on function public.sign_in_gate(text, bytea, uuid, inet, bytea, boolean) is
  'Takes its locks in this order: the address or person, the marks (app codes and new passwords only), the visitor '
  '(strict passwords only). Nothing else takes the lock of a visitor.';

revoke execute on function public.sign_in_gate(text, bytea, uuid, inet, bytea, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.sign_in_gate(text, bytea, uuid, inet, bytea, boolean) to service_role;
