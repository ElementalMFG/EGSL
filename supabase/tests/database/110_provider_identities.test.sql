-- 006 (US4 scenario 3, US3 scenario 8, FR-012): no identity of a provider whose address is not proven.
begin;
select plan(44);

select results_eq(
  $$ select p.prosecdef, 'search_path=""' = any (p.proconfig), p.proacl::text ~ '(^\{|,)(anon|authenticated|service_role)?='
       from pg_proc p where p.oid = 'public.refuse_unproven_identity()'::regprocedure $$,
  $$ values (false, true, false) $$,
  'the function has no rights of its own, search_path="", and no API role may call it'
);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000011001', 'ann-110@example.test', now()),
  ('00000000-0000-4000-8000-000000011002', 'ben-110@example.test', now());

-- As the service does it, with what it makes of the provider's answer.
create function pg_temp.add(provider text, data jsonb, id text default gen_random_uuid()::text) returns text
language sql as $$
  select format('insert into auth.identities (provider_id, user_id, provider, identity_data) values (%L, %L, %L, %L)',
    id, '00000000-0000-4000-8000-000000011001', provider,
    '{"email": "ann-110@example.test", "email_verified": true}'::jsonb || data);
$$;
create function pg_temp.refused(statement text, about text) returns text
language sql as $$
  select throws_ok(statement, '23514', 'the provider did not confirm this address', about);
$$;

-- Microsoft ----------------------------------------------------------------------------------------

select lives_ok(pg_temp.add('azure', jsonb_build_object('custom_claims', jsonb_build_object('xms_edov', proof))),
  format('Microsoft with the proof %s', proof))
  from (values ('true'::jsonb), ('"1"'), ('"true"')) as v(proof);

select pg_temp.refused(pg_temp.add('azure', data), format('Microsoft with %s', data))
  from (values
    ('{}'::jsonb),
    ('{"custom_claims": null}'),
    ('{"custom_claims": {}}'),
    ('{"custom_claims": "xms_edov"}'),
    ('{"custom_claims": {"xms_edov": null}}'),
    ('{"custom_claims": {"xms_edov": false}}'),
    ('{"custom_claims": {"xms_edov": "0"}}'),
    ('{"custom_claims": {"xms_edov": "false"}}'),
    ('{"custom_claims": {"xms_edov": ""}}'),
    ('{"custom_claims": {"xms_edov": 0}}'),
    -- The service does not take the number for a proof either.
    ('{"custom_claims": {"xms_edov": 1}}'),
    ('{"custom_claims": {"xms_edov": [true]}}'),
    -- Not where the service puts the claim.
    ('{"xms_edov": true}'),
    ('{"custom_claims": {"custom_claims": {"xms_edov": true}}}'),
    ('{"custom_claims": {"XMS_EDOV": true}}'),
    -- The service's own judgement counts as well.
    ('{"email_verified": false, "custom_claims": {"xms_edov": true}}')
  ) as v(data);

-- Google -------------------------------------------------------------------------------------------

select lives_ok(pg_temp.add('google', '{}'), 'Google with a confirmed address');
select pg_temp.refused(pg_temp.add('google', data), format('Google with %s', data))
  from (values ('{"email_verified": false}'::jsonb), ('{"email_verified": null}'), ('{"email": null}'), ('{"email": ""}'))
         as v(data);

-- Apple and phones ---------------------------------------------------------------------------------

-- The service calls every address of Apple verified, whatever Apple says, so its word proves nothing. Our server
-- checks Apple's token itself and opens the session by a link (research R9).
select pg_temp.refused(pg_temp.add('apple', data), format('Apple with %s', data))
  from (values ('{}'::jsonb), ('{"email_verified": false}'), ('{"custom_claims": {"is_private_email": true}}')) as v(data);
select pg_temp.refused(pg_temp.add('phone', '{"phone": "15550100", "phone_verified": true}'), 'a phone');

-- The service keeps the name as the caller wrote it: /authorize?provider=AZURE works and is stored like that.
select pg_temp.refused(pg_temp.add(provider, '{"custom_claims": {"xms_edov": true}}'),
  format('a provider that we do not offer: %s', provider))
  from (values ('AZURE'), ('Google'), ('github')) as v(provider);

-- An email address is proven by our own code or link, and registering comes before that.
select lives_ok(pg_temp.add('email', '{"email_verified": false}'), 'our own way in is left alone');

-- Later changes ------------------------------------------------------------------------------------

select lives_ok(pg_temp.add('azure', '{"custom_claims": {"xms_edov": true}}', 'stored'), 'a stored identity');
select pg_temp.refused(
  $$ update auth.identities set last_sign_in_at = now(), identity_data =
       '{"email": "ben-110@example.test", "email_verified": true, "custom_claims": {}}' where provider_id = 'stored' $$,
  'a stored identity cannot take an address without proof');
select pg_temp.refused(
  $$ update auth.identities set identity_data = identity_data - 'custom_claims' where provider_id = 'stored' $$,
  'nor lose the proof of the one it has');
select lives_ok(
  $$ update auth.identities set identity_data =
       '{"email": "new-110@example.test", "email_verified": true, "custom_claims": {"xms_edov": "1"}}'
      where provider_id = 'stored' $$,
  'it can take a new address with proof');

-- Somebody else's account --------------------------------------------------------------------------

-- A row from before the rule, as it could stand in a restored copy.
set local session_replication_role = replica;
insert into auth.identities (provider_id, user_id, provider, identity_data) values
  ('before', '00000000-0000-4000-8000-000000011001', 'azure', '{"email": "ann-110@example.test", "email_verified": true}');
set local session_replication_role = origin;
select pg_temp.refused(
  $$ update auth.identities set user_id = '00000000-0000-4000-8000-000000011002' where provider_id = 'before' $$,
  'an identity without proof cannot go to another account');
select lives_ok(
  $$ update auth.identities set user_id = '00000000-0000-4000-8000-000000011002' where provider_id = 'stored' $$,
  'one with proof can');

-- Soft deletion, as the service does it ------------------------------------------------------------

select lives_ok($$ update auth.identities set identity_data = '{}' where provider_id in ('stored', 'before') $$,
  'the service empties the identities of a deleted account');
select lives_ok($$ update auth.identities set provider_id = 'hash' where provider_id = 'stored' $$,
  'and gives them another id');
select lives_ok(
  $$ insert into auth.identities (provider_id, user_id, provider, identity_data)
     values ('empty', '00000000-0000-4000-8000-000000011001', 'azure', '{}') $$, 'an empty one can be restored');
select pg_temp.refused($$ update auth.identities set identity_data = '{"sub": "1"}' where provider_id = 'hash' $$,
  'only exactly {} is empty');
select pg_temp.refused(
  $$ update auth.identities set identity_data = '{"email": "ben-110@example.test", "email_verified": true}'
      where provider_id = 'hash' $$, 'and an emptied one is filled only with proof');
select * from finish();
rollback;
