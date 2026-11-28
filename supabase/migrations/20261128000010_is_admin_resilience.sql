-- Make is_admin() fail closed.
--
-- is_admin() runs inside the anon read policies (published rows or admin).
-- The language sql version from 20261122000009_session_bound_admin.sql reads
-- auth.sessions and auth.users as its owner (postgres) on every call, so if
-- the hosted postgres role ever lost read access to them, every public read
-- that reaches a draft row would raise 42501 and the public site would go
-- down. This version keeps the same rules and changes only how it gets there:
--   - The token's claims are checked first: role 'authenticated', not an
--     anonymous-user token, sub and session_id UUIDs (pattern-checked before
--     any cast, so a bad claim never raises), sub equal to auth.uid() and
--     auth.role() 'authenticated'. Anything else returns false before the
--     auth tables are read, so anonymous visitors never read auth.sessions or
--     auth.users at all.
--   - Only then is the live session row (matching session_id, same user, not
--     past not_after), the user (not banned, not soft-deleted) and the admin
--     profile looked up.
--   - The whole body runs inside a block that turns insufficient_privilege
--     into false. If the owner cannot read the auth tables, or cannot even use
--     schema auth, admins are refused (not admin) instead of every request
--     failing. Public reads keep working. Each such refusal is written to the
--     server log at LOG level (never sent to the client).
--
-- Same signature, volatility, security, search_path and grants as before;
-- only the language changes (sql to plpgsql). create or replace keeps the
-- owner (postgres) and the grants, which are restated below.
--
-- There is deliberately no pre-flight check here (0009 had one): this is the
-- fix to push when access to the auth tables has been lost, so it must not
-- refuse to apply in exactly that situation. In that state admins are locked
-- out until access is restored, but the public site stays up.

create or replace function public.is_admin()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uuid_pattern constant text :=
    '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  claims jsonb;
  v_user_id uuid;
  v_session_id uuid;
begin
  claims := coalesce(auth.jwt(), '{}'::jsonb);

  if claims ->> 'role' is distinct from 'authenticated'
     or coalesce(claims -> 'is_anonymous', 'false'::jsonb) <> 'false'::jsonb then
    return false;
  end if;

  if jsonb_typeof(claims -> 'sub') = 'string' and claims ->> 'sub' ~* uuid_pattern then
    v_user_id := (claims ->> 'sub')::uuid;
  end if;
  if jsonb_typeof(claims -> 'session_id') = 'string'
     and claims ->> 'session_id' ~* uuid_pattern then
    v_session_id := (claims ->> 'session_id')::uuid;
  end if;
  if v_user_id is null or v_session_id is null then
    return false;
  end if;

  -- auth.uid() is read only once sub is known to be a UUID.
  if v_user_id is distinct from auth.uid()
     or auth.role() is distinct from 'authenticated' then
    return false;
  end if;

  return exists (
    select 1
    from auth.sessions s
    join auth.users u
      on u.id = s.user_id
    join public.profiles p
      on p.id = s.user_id
     and p.role = 'admin'
    where s.id = v_session_id
      and s.user_id = v_user_id
      and (s.not_after is null or s.not_after > now())
      and (u.banned_until is null or u.banned_until <= now())
      and u.deleted_at is null
  );
exception
  when insufficient_privilege then
    -- LOG goes to the server log; clients get it only if they lower
    -- client_min_messages themselves (PostgREST does not), so a lockout shows
    -- up in the Postgres logs without reaching visitors.
    raise log 'is_admin: insufficient_privilege (%), failing closed', sqlerrm;
    return false;
end;
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;
