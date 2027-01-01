-- Sign-in and accounts (006): grant_admin() locks the person before lock_admins(), like every other change. It
-- had them the other way round, so the database ended one of two changes to the same person (40P01).
-- register_admin_session() did not lock the person at all and met the deletion of the same admin in that way.

-- The one order of locks, for every function that takes two or more of them.
comment on function public.lock_person(uuid) is $$The one order of locks:
1. the person: their row in auth.users and the advisory lock of their marks, both by lock_person();
2. lock_admins(), also through begin_admin_change();
3. the rows of the person (customers, admin_*, auth.mfa_factors, auth.sessions, sign_in_events, browser_marks), in any order, as 1 keeps others out.
Deleting an account takes 1 (the row) and 2 in the same order, by the trigger keep_last_admin. Between them it locks the row in admin_users, so whoever holds 2 and needs that row, also by a foreign key, must have taken 1. A change of the password takes 1 and 3.
Different on purpose, and safe:
- sign_in_gate() and sign_in_result() lock the person only against deletion (for key share), which does not conflict with lock_person(). So the gate may take the lock of the marks first. Neither takes 2.
- clean_up_sign_in() and repair_customers() skip people who are locked and take neither 2 nor the lock of the marks.
A new function belongs in the test "one order of locks" in tests/db/parallel.test.ts.$$;

-- As before, but it locks the person first and then looks again whose address it is.
create or replace function public.grant_admin(user_email text, p_actor uuid default null)
returns table (user_id uuid, setup_code text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  actor uuid;
  locked_id uuid;
  matches uuid[];
  target_id uuid;
  is_new boolean;
  new_code text;
begin
  -- Says nothing yet about whom it found: the caller is checked after this.
  select u.id into locked_id
    from auth.users u
   where lower(u.email) = lower(grant_admin.user_email) and u.deleted_at is null
   order by u.id limit 1;
  perform public.lock_person(locked_id);
  actor := public.begin_admin_change(p_actor);

  -- Again, as the address may have changed before the lock.
  select array_agg(u.id) into matches
    from auth.users u
   where lower(u.email) = lower(grant_admin.user_email) and u.deleted_at is null;

  if matches is null then
    raise exception 'no auth user with that email';
  end if;
  if cardinality(matches) > 1 then
    raise exception 'more than one auth user with that email';
  end if;
  -- The address went to somebody else in between, who is not locked.
  if matches[1] is distinct from locked_id then
    raise exception 'no auth user with that email';
  end if;

  select u.id into target_id
    from auth.users u
   where u.id = matches[1] and u.email_confirmed_at is not null;

  if target_id is null then
    raise exception 'that email address is not confirmed';
  end if;

  insert into public.admin_users (user_id, created_by)
  values (target_id, actor)
  on conflict (user_id) do nothing;
  is_new := found;

  if not exists (select 1 from public.admin_users m
                  where m.user_id = target_id and m.setup_done_at is not null) then
    if not is_new then
      -- Changes no value: it puts the new code, and who gave it, into the audit log.
      update public.admin_users m set setup_done_at = null where m.user_id = target_id;
    end if;
    new_code := public.start_admin_setup(target_id);
    perform public.tell_admins(case when is_new then 'admin_added' else 'admin_reset' end, target_id,
                               coalesce(actor::text, 'server'));
  end if;

  perform set_config('app.actor', '', true);
  return query select target_id, new_code;
end;
$$;

-- As before, but it locks the person first.
create or replace function public.register_admin_session(p_user uuid, p_session uuid, p_factor uuid) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.lock_person(p_user);
  perform public.lock_admins();

  -- Sessions that ended. One that only ran out of time stays, as it must not be registered again.
  delete from public.admin_sessions a
   where not exists (select 1 from auth.sessions s where s.id = a.session_id);

  insert into public.admin_sessions (session_id, user_id, factor_id)
  select s.id, m.user_id, a.factor_id
    from public.admin_users m
    join public.admin_apps a on a.user_id = m.user_id
    join auth.sessions s on s.factor_id = a.factor_id
   where m.user_id = p_user
     and m.setup_done_at is not null
     and a.factor_id = p_factor
     and s.id = p_session
     and s.aal = 'aal2'
     -- Also whether it is this person's session.
     and public.session_password_at(m.user_id, s.id) > clock_timestamp() - interval '15 minutes'
  on conflict (session_id) do nothing;
  return found;
end;
$$;
