-- Sign-in and accounts (006): the search of staff for a customer (FR-021), and signing a person out everywhere by
-- the link of an email (US6 scenario 3).

-- With the rights of the caller, so only an admin at work finds other people. The text is no pattern: every
-- character stands for itself.
create function public.find_customers(p_text text)
returns table (id uuid, email text, name text, phone text, company text)
language sql
stable
set search_path = ''
as $$
  select c.id, c.email, c.name, c.phone, c.company
    from public.customers c, (select lower(btrim(p_text)) as part) as t
   where t.part <> ''
     and (strpos(lower(c.email), t.part) > 0 or strpos(lower(c.name), t.part) > 0)
     and not exists (select 1 from public.admin_users m where m.user_id = c.id)
   order by c.email, c.id
   limit 20;
$$;

-- An admin is out as well: a row of admin_sessions counts only as long as its session exists.
create function public.sign_out_everywhere(p_user uuid) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.lock_person(p_user);
  delete from auth.sessions s where s.user_id = p_user;
  perform public.forget_browsers(p_user);
end;
$$;

revoke execute on function public.find_customers(text), public.sign_out_everywhere(uuid)
  from public, anon, authenticated, service_role;
grant execute on function public.find_customers(text) to authenticated;
grant execute on function public.sign_out_everywhere(uuid) to service_role;
