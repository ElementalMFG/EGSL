-- The search of staff (sign-in and accounts, 006, FR-021) gives only what its page shows: no phone and no company.
-- A function cannot change its columns, so it is made anew. Nothing else has changed.
drop function public.find_customers(text);
create function public.find_customers(p_text text)
returns table (id uuid, email text, name text)
language sql
stable
set search_path = ''
as $$
  select c.id, c.email, c.name
    from public.customers c, (select lower(btrim(p_text)) as part) as t
   where t.part <> ''
     and (strpos(lower(c.email), t.part) > 0 or strpos(lower(c.name), t.part) > 0)
     and not exists (select 1 from public.admin_users m where m.user_id = c.id)
   order by c.email, c.id
   limit 20;
$$;

revoke execute on function public.find_customers(text) from public, anon, authenticated, service_role;
grant execute on function public.find_customers(text) to authenticated;
