begin;
select plan(32);

-- is_admin() runs inside the anon read policies, so it must never be the
-- reason a public read fails. Two things are checked here:
--   1. Tokens that can never be admin (anon, anonymous users, missing or
--      malformed claims) get false without reading auth.sessions or
--      auth.users at all. pg_stat_xact_user_tables counts the scans of each
--      table in the current transaction, so the counts before and after a
--      call show whether the call read those tables.
--   2. When the function owner cannot read the auth tables, is_admin() is
--      false (fail closed) instead of raising insufficient_privilege. The
--      postgres role cannot revoke its own select on auth.sessions (it was
--      granted by supabase_auth_admin, and postgres also reads every table
--      through pg_read_all_data), so the test hands the real function to a
--      stand-in owner that has no access, inside this rolled-back transaction.

-- Scans of auth.sessions and auth.users so far in this transaction.
create function pg_temp.auth_reads()
returns bigint
language sql
as $$
  select coalesce(sum(coalesce(seq_scan, 0) + coalesce(idx_scan, 0)), 0)::bigint
  from pg_catalog.pg_stat_xact_user_tables
  where relid in ('auth.sessions'::regclass, 'auth.users'::regclass)
$$;

-- Shape ------------------------------------------------------------------------
select function_lang_is(
  'public', 'is_admin', array[]::text[], 'plpgsql', 'is_admin is plpgsql'
);
select is_definer('public', 'is_admin', array[]::text[], 'is_admin is security definer');
select volatility_is('public', 'is_admin', array[]::text[], 'stable', 'is_admin is stable');
select ok(
  (select proconfig @> array['search_path=""'] from pg_proc
    where oid = 'public.is_admin()'::regprocedure),
  'is_admin pins search_path to empty'
);

-- Fixtures (as postgres) ---------------------------------------------------------
select tests.create_user('resilience-admin@example.test', true) as a \gset
select tests.create_session(:'a') as live \gset

delete from public.page_sections;
insert into public.page_sections (id, page, key, heading, is_published)
values
  ('00000000-0000-0000-0000-000000008701', 'home', 'hero', 'Published heading', true),
  ('00000000-0000-0000-0000-000000008702', 'home', 'intro', 'Draft heading', false);

-- 1. Tokens that can never be admin do not read the auth tables -------------------
select pg_temp.auth_reads() as reads \gset
select tests.as_anon();
select is(public.is_admin(), false, 'anon is not admin');
select is(
  (select count(*) from public.page_sections), 1::bigint,
  'anon reads the published section only'
);
select tests.reset_role();
select is(
  pg_temp.auth_reads(), :'reads'::bigint,
  'anon calls and anon public reads do not read auth.sessions or auth.users'
);

select pg_temp.auth_reads() as reads \gset
select tests.authenticate_as_session(:'a', :'live', '{"role": "anon"}');
select is(public.is_admin(), false, 'a token whose role claim is anon is not admin');
select tests.reset_role();
select tests.authenticate_as_session(:'a', :'live', '{"is_anonymous": true}');
select is(public.is_admin(), false, 'an anonymous-user token is not admin');
select tests.reset_role();
select tests.authenticate_as_session(:'a', :'live', '{"is_anonymous": "yes"}');
select is(public.is_admin(), false, 'a malformed is_anonymous is not admin');
select tests.reset_role();
select tests.authenticate_as_session(:'a', null);
select is(public.is_admin(), false, 'a token without session_id is not admin');
select tests.reset_role();
select tests.authenticate_as_session(:'a', null, '{"session_id": "not-a-uuid"}');
select is(public.is_admin(), false, 'a malformed session_id is not admin');
select tests.reset_role();
select tests.authenticate_as_session(:'a', :'live', '{"sub": "not-a-uuid"}');
select is(public.is_admin(), false, 'a malformed sub is not admin');
select tests.reset_role();
select tests.authenticate_as_session(:'a', :'live');
select set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
select is(public.is_admin(), false, 'a sub that disagrees with auth.uid() is not admin');
select tests.reset_role();
select is(
  pg_temp.auth_reads(), :'reads'::bigint,
  'tokens rejected by their claims do not read auth.sessions or auth.users'
);

-- Positive control: a real admin token does read them, so the counter works.
select pg_temp.auth_reads() as reads \gset
select tests.authenticate_as_session(:'a', :'live');
select is(public.is_admin(), true, 'an admin with a live session is admin');
select is(
  (select count(*) from public.page_sections), 2::bigint,
  'an admin with a live session sees the draft section'
);
select tests.reset_role();
select cmp_ok(
  pg_temp.auth_reads(), '>', :'reads'::bigint,
  'an admin token is checked against auth.sessions and auth.users'
);

-- 2. The owner cannot read the auth tables: false, not an error -------------------
-- The stand-in owner may use schema auth (through anon, for auth.jwt() and
-- auth.uid()) and read public.profiles, but has no select on auth.sessions or
-- auth.users. postgres gets SET on it so it can hand the function over.
create role tests_is_admin_owner nologin noinherit;
grant tests_is_admin_owner to postgres with set true;
grant anon to tests_is_admin_owner with inherit true;
grant create on schema public to tests_is_admin_owner;
grant select on public.profiles to tests_is_admin_owner;
alter function public.is_admin() owner to tests_is_admin_owner;

select ok(
  not has_table_privilege('tests_is_admin_owner', 'auth.sessions', 'select')
    and not has_table_privilege('tests_is_admin_owner', 'auth.users', 'select')
    and has_schema_privilege('tests_is_admin_owner', 'auth', 'usage'),
  'the stand-in owner uses schema auth but cannot read auth.sessions or auth.users'
);

select tests.as_anon();
select lives_ok(
  $q$select public.is_admin()$q$,
  'anon is_admin() does not raise when the owner cannot read the auth tables'
);
select is(public.is_admin(), false, 'anon is still not admin');
select lives_ok(
  $q$select count(*) from public.page_sections$q$,
  'anon public reads still work when the owner cannot read the auth tables'
);
select is(
  (select count(*) from public.page_sections), 1::bigint,
  'anon still reads the published section only'
);
select tests.reset_role();

select tests.authenticate_as_session(:'a', :'live');
select lives_ok(
  $q$select public.is_admin()$q$,
  'an admin''s is_admin() does not raise when the owner cannot read the auth tables'
);
select is(
  public.is_admin(), false,
  'an admin is not admin while the auth tables are unreadable (fails closed)'
);
select is(
  (select count(*) from public.page_sections), 1::bigint,
  'that admin sees only the published section, without an error'
);
select is(
  tests.row_count($q$update public.page_sections set heading = 'Edited'$q$),
  0::bigint, 'that admin updates no section'
);
select throws_ok(
  $q$insert into public.page_sections (page, key, heading) values ('about', 'story', 'New')$q$,
  '42501', null, 'that admin cannot insert a section'
);
select tests.reset_role();

-- Without usage on schema auth as well (auth.jwt() itself is unreadable), a
-- public read still works.
revoke anon from tests_is_admin_owner;
select ok(
  not has_schema_privilege('tests_is_admin_owner', 'auth', 'usage'),
  'the stand-in owner can no longer use schema auth'
);
select tests.as_anon();
select lives_ok(
  $q$select count(*) from public.page_sections$q$,
  'anon public reads still work when the owner cannot use schema auth'
);
select is(public.is_admin(), false, 'anon is not admin when the owner cannot use schema auth');
select tests.reset_role();
select tests.authenticate_as_session(:'a', :'live');
select is(
  public.is_admin(), false,
  'an admin is not admin when the owner cannot use schema auth'
);
select tests.reset_role();

select * from finish();
rollback;
