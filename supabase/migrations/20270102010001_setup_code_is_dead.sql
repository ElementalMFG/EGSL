-- Sign-in and accounts (006): whether five wrong tries have ended the set-up code of this admin. The page then says
-- so: a pause is over after 15 minutes, but this code never works again.

create function public.setup_code_is_dead(p_user uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admin_setup s where s.user_id = p_user and s.tries >= 5);
$$;

revoke execute on function public.setup_code_is_dead(uuid) from public, anon, authenticated;
grant execute on function public.setup_code_is_dead(uuid) to service_role;
