-- 006 (US4 scenario 3, US3 scenario 8, FR-012): no identity of a provider whose address is not proven.
begin;
select plan(38);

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

-- Google and Apple ---------------------------------------------------------------------------------

select lives_ok(pg_temp.add(provider, '{}'), format('%s with a confirmed address', provider))
  from (values ('google'), ('apple')) as v(provider);
select pg_temp.refused(pg_temp.add(provider, data), format('%s with %s', provider, data))
  from (values ('google'), ('apple')) as p(provider),
       (values ('{"email_verified": false}'::jsonb), ('{"email_verified": null}'), ('{"email": null}'), ('{"email": ""}'))
         as v(data);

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
select * from finish();
rollback;
