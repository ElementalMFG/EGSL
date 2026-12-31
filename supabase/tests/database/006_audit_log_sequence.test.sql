-- Task 2: no API role can touch the audit_log identity sequence, and audit_row() still writes for
-- anon and service_role without those grants (authenticated is covered by 005).
begin;
select plan(11);

select ok(
  not has_sequence_privilege(r.role_name, 'public.audit_log_id_seq', p.privilege),
  format('%s has no %s on the audit_log id sequence', r.role_name, p.privilege)
)
from unnest(array['anon', 'authenticated', 'service_role']) with ordinality as r(role_name, i),
     unnest(array['usage', 'select', 'update']) with ordinality as p(privilege, j)
order by r.i, p.j;

create table public.zz_seq (id int primary key);
grant insert on public.zz_seq to anon, service_role;
create trigger audit after insert on public.zz_seq
  for each row execute function public.audit_row('id');

set local role anon;
select lives_ok($$ insert into public.zz_seq values (1) $$,
  'an anon write to an audited table succeeds');
reset role;

set local role service_role;
select lives_ok($$ insert into public.zz_seq values (2) $$,
  'a service_role write to an audited table succeeds');
reset role;

select * from finish();
rollback;
