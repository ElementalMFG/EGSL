-- Task 4 (T024, T025, T026, T040): business_settings, its seed and launch_readiness().
-- The seed assertions need `supabase db reset` (supabase/seed/10-settings.sql); every other row is
-- created here (zz020 keys). Users: ...2001 is an admin member, ...2002 is not.
begin;
select plan(106);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000002001', 'member-020@example.com'),
  ('00000000-0000-4000-8000-000000002002', 'outsider-020@example.com');
insert into public.admin_users (user_id) values ('00000000-0000-4000-8000-000000002001');

-- Shape ------------------------------------------------------------------------------------------

select has_table('public', 'business_settings', 'business_settings exists');
select columns_are('public', 'business_settings',
  array['key', 'value', 'status', 'is_public', 'description', 'updated_at', 'updated_by'],
  'business_settings has the data-model columns');
select col_is_pk('public', 'business_settings', 'key', 'business_settings is keyed on key');
select col_type_is('public', 'business_settings', 'value', 'jsonb', 'value is jsonb');
select col_type_is('public', 'business_settings', 'updated_at', 'timestamp with time zone',
  'updated_at is timestamptz');
select col_type_is('public', 'business_settings', 'updated_by', 'uuid', 'updated_by is uuid');

select has_function('public', 'launch_readiness', array[]::text[], 'launch_readiness() exists');
select is(
  pg_get_function_result(to_regprocedure('public.launch_readiness()')),
  'TABLE(item text, reason text)',
  'launch_readiness returns table(item text, reason text)');

select results_eq(
  $$ select pg_get_function_result(p.oid), l.lanname::text collate "default", p.prosecdef,
            p.provolatile::text collate "default",
            array_to_string(p.proconfig, ',') collate "default"
       from pg_proc p join pg_language l on l.oid = p.prolang
      where p.oid = to_regprocedure('public.public_settings()') $$,
  $$ values ('TABLE(key text, value jsonb)', 'sql', true, 's', 'search_path=""') $$,
  'public_settings returns only key and value, as a stable definer function with no search path');

-- Seed -------------------------------------------------------------------------------------------
-- Checked before this file adds any row of its own.

select results_eq(
  $$ select key collate "default", status collate "default", is_public
       from public.business_settings
      order by key collate "C" $$,
  $$ values
       ('alerts.recipients', 'todo_owner', false),
       ('auth.admin_idle_minutes', 'set', false),
       ('auth.admin_max_hours', 'set', false),
       ('auth.customer_idle_days', 'set', false),
       ('auth.history_days', 'set', false),
       ('auth.password_tries', 'set', false),
       ('auth.password_tries_per_address', 'set', false),
       ('auth.pause_minutes', 'set', false),
       ('business.mission', 'set', true),
       ('business.name', 'set', true),
       ('business.service_area', 'todo_owner', false),
       ('business.tagline', 'set', true),
       ('business.timezone', 'todo_owner', false),
       ('business.value', 'set', true),
       ('business.vision', 'set', true),
       ('business.years_in_business', 'todo_owner', false),
       ('contact.address', 'todo_owner', false),
       ('contact.email', 'todo_owner', false),
       ('contact.phone', 'todo_owner', false),
       ('email.daily_allowance', 'set', false),
       ('hours.weekly', 'todo_owner', false),
       ('policy.cancellation', 'todo_owner', false),
       ('policy.damage_waiver', 'todo_owner', false),
       ('policy.delivery', 'todo_owner', false),
       ('policy.deposit', 'todo_owner', false),
       ('policy.id_insurance', 'todo_owner', false),
       ('policy.late_fee', 'todo_owner', false),
       ('policy.pickup_return', 'todo_owner', false),
       ('policy.vetting_threshold', 'todo_owner', false),
       ('social.facebook', 'set', true),
       ('social.instagram', 'set', true) $$,
  'the seeded keys, statuses and is_public flags are exactly the data-model list');

select results_eq(
  $$ select count(*), bool_and(value = to_jsonb('TODO(owner)'::text))
       from public.business_settings where status = 'todo_owner' $$,
  $$ values (16::bigint, true) $$,
  'every todo_owner value is "TODO(owner)"');

-- Verbatim from docs/rebuild/business-facts.md, each stored as a JSON string.
select is(
  (select value from public.business_settings where key = s.key), to_jsonb(s.expected),
  s.key || ' holds the owner fact verbatim')
  from (values
    ('business.name', 'E.G. Sound & Lighting'),
    ('business.tagline', 'Creating Experiences for People to Experience Creation'),
    ('business.mission', 'E.G. Sound & Lighting offers a wide variety of elegant and intelligent installations to meet your needs in Events Production, Event Management, Sound & Lighting, Stage Design, Stage, Dome and Equipment Rentals and Art Installations. Our design and support serve as a medium to take part in a community and movement that not only symbolize progressive themes and aesthetics but combined with a vision that is a lifestyle built around making event production more accessible and collaborative than ever before.'),
    ('business.vision', 'We support your event with incredible versatile builds and structures, which we can populate with all the sound and lighting needed, designed and deployed with strict environmental standards, sustainable development and intersectional living in mind.'),
    ('business.value', 'We seek to thrive, inspire and transform your event experiences and locations into awe-inspiring works of art. Our projects also take us to where we can meet exciting new people while traveling, building results fast and handling all equipment big and small. With diligent, hard work and the drive to create the best possible experience for our clients and their clients and attendees, we help you build the dream.'),
    ('social.facebook', 'https://www.facebook.com/egsoundlighting'),
    ('social.instagram', 'https://instagram.com/e.g._sound_and_lighting/')
  ) as s(key, expected);

-- The limits of sign-in have a value in the code as well, so a missing one does not stop the launch.
create temp table seeded_keys as
  select key from public.business_settings where key not like 'auth.%' and key not like 'email.%';
grant select on seeded_keys to authenticated;

-- Launch readiness on the seeded settings --------------------------------------------------------

-- One active item, so that the inventory row must be absent whatever has been seeded.
insert into public.equipment_categories (id, slug, name) values
  ('00000000-0000-4000-8000-0000000020c1', 'zz020-cat', 'ZZ020');
insert into public.equipment
  (import_key, category_id, name, tracking, booking_mode, status)
values
  ('zz020-item', '00000000-0000-4000-8000-0000000020c1', 'Item', 'serialized', 'self_serve',
   'active');

create function pg_temp.admin_session() returns void
language sql as $f$
  select set_config('request.jwt.claims',
    '{"sub":"00000000-0000-4000-8000-000000002001","role":"authenticated","aal":"aal2"}', true)
$f$;

set local role authenticated;
select pg_temp.admin_session();

select results_eq(
  $$ select item collate "default" from public.launch_readiness() order by item collate "C" $$,
  $$ values ('alerts.recipients'), ('business.service_area'), ('business.timezone'),
            ('business.years_in_business'), ('contact.address'), ('contact.email'),
            ('contact.phone'), ('hours.weekly'),
            ('policy.cancellation'), ('policy.damage_waiver'), ('policy.delivery'),
            ('policy.deposit'), ('policy.id_insurance'), ('policy.late_fee'),
            ('policy.pickup_return'), ('policy.vetting_threshold') $$,
  'with an active item, readiness lists each todo_owner key once and no inventory row');
select is_empty(
  $$ select item from public.launch_readiness() where coalesce(btrim(reason), '') = '' $$,
  'every readiness row has a reason');

reset role;
update public.equipment set status = 'retired';
set local role authenticated;
select pg_temp.admin_session();

select results_eq(
  $$ select item collate "default" from public.launch_readiness() order by item collate "C" $$,
  $$ values ('alerts.recipients'), ('business.service_area'), ('business.timezone'),
            ('business.years_in_business'), ('contact.address'), ('contact.email'),
            ('contact.phone'), ('hours.weekly'), ('inventory'),
            ('policy.cancellation'), ('policy.damage_waiver'), ('policy.delivery'),
            ('policy.deposit'), ('policy.id_insurance'), ('policy.late_fee'),
            ('policy.pickup_return'), ('policy.vetting_threshold') $$,
  'with all equipment retired, readiness adds inventory');
select results_eq(
  $$ select reason collate "default" from public.launch_readiness() where item = 'inventory' $$,
  $$ values ('not approved') $$,
  'the inventory reason is "not approved"');

-- Constraints ------------------------------------------------------------------------------------

reset role;
select set_config('request.jwt.claims', '', true);

select throws_ok(
  format($$ insert into public.business_settings (key, value, status)
            values (%L, '"x"', 'set') $$, k),
  '23514', null, format('key %L is refused', k))
  from unnest(array['Contact.Phone', '.phone', 'contact phone', 'contact.', 'contact..phone',
                    '1contact', '']) as k;

select lives_ok(
  $$ insert into public.business_settings (key, value, status)
     values ('zz020.a_1.2', '"x"', 'set') $$,
  'a dotted lower-case key with digits and underscores is accepted');
select results_eq(
  $$ select is_public, updated_at = now() from public.business_settings
      where key = 'zz020.a_1.2' $$,
  $$ values (false, true) $$,
  'is_public defaults to false and updated_at to now()');
select throws_ok(
  $$ insert into public.business_settings (key, value, status)
     values ('zz020.a_1.2', '"y"', 'set') $$,
  '23505', null, 'a duplicate key is refused');
select throws_ok(
  $$ insert into public.business_settings (key, value, status)
     values ('zz020.bad', '"x"', 'draft') $$,
  '23514', null, 'an unknown status is refused');
select throws_ok(
  $$ insert into public.business_settings (key, value, status)
     values ('zz020.bad', null, 'set') $$,
  '23502', null, 'value cannot be null');
select throws_ok(
  $$ insert into public.business_settings (key, value, status)
     values ('zz020.bad', '"x"', null) $$,
  '23502', null, 'status cannot be null');
select throws_ok(
  $$ insert into public.business_settings (key, value, status)
     values ('zz020.bad', '"a real value"', 'todo_owner') $$,
  '23514', null, 'a todo_owner setting can only hold "TODO(owner)"');

-- A set value is never the placeholder or JSON null.
select throws_ok(
  format($$ insert into public.business_settings (key, value, status)
            values (%L, %L, 'set') $$, k, v),
  '23514', null, format('inserting a set setting with value %s is refused', v))
  from (values ('zz020.bad_todo', '"TODO(owner)"'), ('zz020.bad_null', 'null')) as b(k, v);

insert into public.business_settings (key, value, status)
values ('zz020.flip', '"TODO(owner)"', 'todo_owner');
select throws_ok(
  $$ update public.business_settings set status = 'set' where key = 'zz020.flip' $$,
  '23514', null, 'marking a todo_owner setting set without a new value is refused');
select throws_ok(
  $$ update public.business_settings set status = 'set', value = 'null'
      where key = 'zz020.flip' $$,
  '23514', null, 'marking a setting set with JSON null is refused');
select lives_ok(
  $$ update public.business_settings set status = 'set', value = '"real"'
      where key = 'zz020.flip' $$,
  'marking a setting set with a real value is accepted');
select throws_ok(
  $$ update public.business_settings set value = '"TODO(owner)"' where key = 'zz020.flip' $$,
  '23514', null, 'putting the placeholder back into a set setting is refused');

-- Nor any text that starts with the placeholder, or an empty list or object.
select throws_ok(
  format($$ insert into public.business_settings (key, value, status)
            values (%L, %L, 'set') $$, 'zz020.unfilled_' || n, v),
  '23514', null, format('a set setting with value %s is refused as not filled in', v))
  from unnest(array['"TODO(owner): ask about this"', '" \n\u00a0TODO(owner)"', '"todo(Owner) later"',
                    '[]', '{}']) with ordinality as b(v, n);
select throws_ok(
  $$ update public.business_settings set value = '"TODO(owner): later"' where key = 'zz020.flip' $$,
  '23514', null, 'changing a set setting to a placeholder with a note is refused');
select lives_ok(
  $$ insert into public.business_settings (key, value, status) values
       ('zz020.todo_word', '"Todo lists for owners"', 'set'), ('zz020.list', '["a"]', 'set') $$,
  'other text that starts with "todo" and a filled list are accepted');

-- Blank text is not a value.
select throws_ok(
  format($$ insert into public.business_settings (key, value, status)
            values ('zz020.blank', %L, 'set') $$, v),
  '23514', null, format('a set setting with value %s is refused', v))
  from unnest(array['""', '"   "', '"\t\r\n"', '"\u00a0"']) as v;
select throws_ok(
  $$ update public.business_settings set value = '" "' where key = 'zz020.flip' $$,
  '23514', null, 'blanking a set setting is refused');
select lives_ok(
  $$ insert into public.business_settings (key, value, status) values
       ('zz020.padded', '"\n x "', 'set'), ('zz020.number', '0', 'set'),
       ('zz020.object', '{"a": ""}', 'set') $$,
  'padded text and values that are not text are accepted');

-- Grants and policies ----------------------------------------------------------------------------

select results_eq(
  $$ select a.grantee::regrole::text collate "default", a.privilege_type::text collate "default"
       from pg_class c, aclexplode(c.relacl) a
      where c.oid = 'public.business_settings'::regclass
        and a.grantee in (0, 'anon'::regrole, 'authenticated'::regrole, 'service_role'::regrole)
      order by a.grantee::regrole::text collate "C", a.privilege_type::text collate "C" $$,
  $$ values ('authenticated', 'DELETE'), ('authenticated', 'INSERT'),
            ('authenticated', 'SELECT'), ('authenticated', 'UPDATE'),
            ('service_role', 'SELECT') $$,
  'API-role grants on business_settings are exactly those listed (no truncate)');

select ok(
  not has_function_privilege('anon', 'public.launch_readiness()', 'execute'),
  'anon cannot execute launch_readiness');
select ok(
  has_function_privilege('authenticated', 'public.launch_readiness()', 'execute'),
  'authenticated can execute launch_readiness');
select ok(
  not has_function_privilege('service_role', 'public.launch_readiness()', 'execute'),
  'service_role cannot execute launch_readiness');

select results_eq(
  $$ select count(*) > 0,
            bool_and(concat_ws(' ', qual, with_check) !~* 'is_admin'
                     or concat_ws(' ', qual, with_check) ~* 'select\s+(public\.)?is_admin\(\)')
       from pg_policies
      where schemaname = 'public' and tablename = 'business_settings' $$,
  $$ values (true, true) $$,
  'policies call is_admin() only as (select public.is_admin())');

-- Row-level security -----------------------------------------------------------------------------

-- One fixture per combination of is_public and status.
insert into public.business_settings (key, value, status, is_public) values
  ('zz020.public_set', '"a"', 'set', true),
  ('zz020.hidden', '"b"', 'set', false),
  ('zz020.public_todo', '"TODO(owner)"', 'todo_owner', true),
  ('zz020.private_todo', '"TODO(owner)"', 'todo_owner', false);

create function pg_temp.seen() returns text[]
language sql as $f$
  select array_agg(key order by key collate "C") from public.business_settings
$f$;

create temp table expected as
select
  array['business.mission', 'business.name', 'business.tagline', 'business.value',
        'business.vision', 'social.facebook', 'social.instagram', 'zz020.public_set'] as public_keys,
  (select array_agg(key order by key collate "C") from public.business_settings) as all_keys;
grant select on expected to anon, authenticated;

-- What public_settings() must return.
create temp table public_rows as
select key, value from public.business_settings
 where key = any((select public_keys from expected)::text[]);
grant select on public_rows to anon, authenticated;

-- 'refused' means 42501 or zero rows affected.
create function pg_temp.outcome(statement text) returns text
language plpgsql as $f$
declare n bigint;
begin
  execute statement;
  get diagnostics n = row_count;
  return case when n = 0 then 'refused' else format('wrote %s', n) end;
exception
  when insufficient_privilege then return 'refused';
  when others then return format('error %s: %s', sqlstate, sqlerrm);
end $f$;

-- Every statement is valid and hits one row when an admin runs it (proven below).
create temp table writes (n int, what text, statement text);
insert into writes values
  (1, 'insert a setting',
   $$ insert into public.business_settings (key, value, status, is_public)
      values ('zz020.written', '"w"', 'set', true) $$),
  (2, 'update a public setting',
   $$ update public.business_settings set value = '"changed"' where key = 'zz020.public_set' $$),
  (3, 'update a private setting',
   $$ update public.business_settings set is_public = true where key = 'zz020.hidden' $$),
  (4, 'delete a setting',
   $$ delete from public.business_settings where key = 'zz020.public_set' $$);
grant select on writes to anon, authenticated;

create function pg_temp.snapshot() returns jsonb
language sql as $f$
  select jsonb_build_object(
    'settings', (select jsonb_agg(to_jsonb(s) order by s.key) from public.business_settings s),
    'audit_rows', (select count(*) from public.audit_log
                    where table_name = 'business_settings'))
$f$;

create temp table before_writes as select pg_temp.snapshot() as state;

-- anon
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_ok('select key from public.business_settings', '42501', null,
  'anon cannot read the settings table');
select results_eq(
  'select key, value from public.public_settings() order by key collate "C"',
  'select key, value from public_rows order by key collate "C"',
  'anon gets exactly the public set keys and values from public_settings');
select is(pg_temp.outcome(statement), 'refused', 'anon cannot ' || what)
  from writes order by n;
select throws_ok('select * from public.launch_readiness()', '42501', null,
  'calling launch_readiness as anon is refused');
reset role;
select is(pg_temp.snapshot(), (select state from before_writes), 'anon changed nothing');

-- signed in with MFA, not a member
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000002002","role":"authenticated","aal":"aal2"}', true);
select is_empty('select key from public.business_settings',
  'a non-admin sees no row of the settings table');
select results_eq(
  'select key, value from public.public_settings() order by key collate "C"',
  'select key, value from public_rows order by key collate "C"',
  'a non-admin gets exactly the public set keys and values from public_settings');
select is(pg_temp.outcome(statement), 'refused', 'a non-admin cannot ' || what)
  from writes order by n;
select throws_ok('select * from public.launch_readiness()', '42501',
  'only an admin signed in with MFA can check launch readiness',
  'launch_readiness refuses a non-admin');
reset role;
select is(pg_temp.snapshot(), (select state from before_writes), 'the non-admin changed nothing');

-- member without MFA
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000002001","role":"authenticated","aal":"aal1"}', true);
select is_empty('select key from public.business_settings',
  'an aal1 admin sees no row of the settings table');
select is(pg_temp.outcome(statement), 'refused', 'an aal1 admin cannot ' || what)
  from writes order by n;
select throws_ok('select * from public.launch_readiness()', '42501',
  'only an admin signed in with MFA can check launch readiness',
  'launch_readiness refuses an aal1 admin');
reset role;
select is(pg_temp.snapshot(), (select state from before_writes), 'the aal1 admin changed nothing');

-- admin
set local role authenticated;
select pg_temp.admin_session();
select is(pg_temp.seen(), (select all_keys from expected), 'an aal2 admin reads every setting');
select is(pg_temp.outcome((select statement from writes where n = 1)), 'wrote 1',
  'an aal2 admin can insert a setting');
select is(pg_temp.outcome((select statement from writes where n = 2)), 'wrote 1',
  'an aal2 admin can update a public setting');
select is(pg_temp.outcome((select statement from writes where n = 3)), 'wrote 1',
  'an aal2 admin can update a private setting');
select is(pg_temp.outcome((select statement from writes where n = 4)), 'wrote 1',
  'an aal2 admin can delete a setting');

-- An admin edit of a seeded setting --------------------------------------------------------------

reset role;
select results_eq(
  $$ select updated_by, updated_at < now() from public.business_settings
      where key = 'contact.phone' $$,
  $$ values (null::uuid, true) $$,
  'a seeded setting starts with no updated_by and an earlier updated_at');

set local role authenticated;
select pg_temp.admin_session();
select is(
  pg_temp.outcome($$ update public.business_settings
                        set value = '"zz020 phone"', status = 'set'
                      where key = 'contact.phone' $$),
  'wrote 1', 'an aal2 admin can fill in a todo_owner setting');
select is_empty(
  $$ select 1 from public.launch_readiness() where item = 'contact.phone' $$,
  'a filled-in setting leaves the readiness list');

reset role;
select results_eq(
  $$ select value, updated_by, updated_at = now() from public.business_settings
      where key = 'contact.phone' $$,
  $$ values ('"zz020 phone"'::jsonb, '00000000-0000-4000-8000-000000002001'::uuid, true) $$,
  'the edit is saved, with updated_by and updated_at set');
-- at = now() picks this transaction's rows, not the seed's insert.
select results_eq(
  $$ select action, actor, old_row ->> 'value', new_row ->> 'value'
       from public.audit_log
      where table_name = 'business_settings' and record_id = 'contact.phone' and at = now() $$,
  $$ values ('update', '00000000-0000-4000-8000-000000002001'::uuid,
             'TODO(owner)', 'zz020 phone') $$,
  'the edit writes exactly one audit row');

-- Re-seeding does not overwrite an admin edit ----------------------------------------------------

set local role authenticated;
select pg_temp.admin_session();
select is(
  pg_temp.outcome($$ update public.business_settings set value = '"zz020 name"'
                      where key = 'business.name' $$),
  'wrote 1', 'an aal2 admin can edit a seeded value');
reset role;

-- The edited rows now hold the admin's id, which the public must not reach. The admin writes above
-- also published zz020.hidden, added zz020.written and deleted zz020.public_set.
update public_rows set value = '"zz020 name"' where key = 'business.name';
delete from public_rows where key = 'zz020.public_set';
insert into public_rows values ('zz020.hidden', '"b"'), ('zz020.written', '"w"');

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select results_eq(
  'select key, value from public.public_settings() order by key collate "C"',
  'select key, value from public_rows order by key collate "C"',
  'after an admin edit, anon gets the new public values');
select throws_ok('select updated_by from public.business_settings', '42501', null,
  'after an admin edit, anon cannot read who made it');
reset role;

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000002002","role":"authenticated","aal":"aal2"}', true);
select results_eq(
  'select key, value from public.public_settings() order by key collate "C"',
  'select key, value from public_rows order by key collate "C"',
  'after an admin edit, a non-admin gets the new public values');
select is_empty('select updated_by from public.business_settings',
  'after an admin edit, a non-admin cannot read who made it');
reset role;
select set_config('request.jwt.claims', '', true);

select lives_ok(
  $$ insert into public.business_settings (key, value, status, is_public)
     values ('business.name', to_jsonb('E.G. Sound & Lighting'::text), 'set', true)
     on conflict (key) do nothing $$,
  're-running the seed row succeeds');
select results_eq(
  $$ select value, updated_by from public.business_settings where key = 'business.name' $$,
  $$ values ('"zz020 name"'::jsonb, '00000000-0000-4000-8000-000000002001'::uuid) $$,
  're-seeding leaves the admin edit in place');
select is(
  (select count(*) from public.audit_log
    where table_name = 'business_settings' and record_id = 'business.name' and at = now()),
  1::bigint,
  're-seeding writes no audit row');

-- Launch readiness: nothing left, then missing rows ----------------------------------------------

delete from public.business_settings where key like 'zz020.%';
update public.business_settings set value = '"zz020 value"', status = 'set';
update public.equipment set status = 'active' where import_key = 'zz020-item';

set local role authenticated;
select pg_temp.admin_session();
select is_empty('select * from public.launch_readiness()',
  'with every setting set and an active item, nothing blocks the launch');

delete from public.business_settings where key = 'social.facebook';
select results_eq(
  $$ select item collate "default", reason collate "default" from public.launch_readiness() $$,
  $$ values ('social.facebook', 'missing') $$,
  'a deleted setting is reported as missing');

insert into public.business_settings (key, value, status)
values ('zz020.extra', '"TODO(owner)"', 'todo_owner');
select results_eq(
  $$ select item collate "default", reason collate "default" from public.launch_readiness()
      order by item collate "C" $$,
  $$ values ('social.facebook', 'missing'), ('zz020.extra', 'waiting for the owner') $$,
  'a todo_owner setting that is not required is reported too');

-- Also keeps the function's list of required keys equal to supabase/seed/10-settings.sql, without the
-- limits of sign-in.
delete from public.business_settings;
select results_eq(
  $$ select item collate "default", reason collate "default" from public.launch_readiness()
      order by item collate "C" $$,
  $$ select key collate "default", 'missing' collate "default" from seeded_keys
      order by key collate "C" $$,
  'with no settings, exactly the seeded keys that need an owner''s answer are reported as missing');
select is((select count(*) from public.launch_readiness()), 23::bigint,
  'with no settings, all 23 keys are listed');
reset role;

select * from finish();
rollback;
