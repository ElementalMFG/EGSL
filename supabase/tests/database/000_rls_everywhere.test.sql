-- Every table in the public schema must have row-level security enabled (plan section 5.3).
-- Fails as soon as a migration adds a table without `alter table ... enable row level security`.
begin;
select plan(1);

select is_empty(
  $$
    select c.relname
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and not c.relrowsecurity
  $$,
  'every public table has row-level security enabled'
);

select * from finish();
rollback;
