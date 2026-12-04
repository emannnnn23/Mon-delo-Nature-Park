# Admin setup

How to create and remove admin accounts for the Mondelos Nature Park CMS. There is no public registration: admins are created by hand in the Supabase Dashboard.

Menu labels in the Dashboard can change between releases. If a label below does not match, look for the closest one. Never paste a key or password into this repository, an issue or a chat.

## 1. Turn off public sign-ups (once per project)

1. Open the Supabase Dashboard and select the project.
2. Go to **Authentication** → **Sign In / Providers**.
3. Turn **off** "Allow new users to sign up".
4. Save.

## 2. Add the user

1. In the Dashboard, go to **Authentication** → **Users**.
2. Click **Add user** → **Create new user**.
3. Enter the admin's email and a strong password.
4. Tick auto-confirm (the label is usually "Auto Confirm User"), so no confirmation email is needed.
5. Click **Create user**.

## 3. Give the user the admin role

A new user has no access to the CMS until a profile row exists.

1. In the Dashboard, go to **SQL Editor** → **New query**.
2. Paste the snippet below, replacing `<name>` and `<email>` (keep the quotes):

```sql
insert into public.profiles (id, full_name, role)
select id, '<name>', 'admin'
from auth.users
where email = '<email>';
```

3. Click **Run**. Expected result: one row inserted. If it inserts 0 rows, the email does not match a user from step 2.

## 4. Test the login

1. Open `/admin/login` on the live site (https://mondelos-nature-park.vercel.app/admin/login).
2. Sign in with the email and password from step 2.
3. You should land on the admin dashboard. If you see "not authorized", check the profile row from step 3.

## 5. Remove an admin

Run in **SQL Editor**, replacing `<email>`:

```sql
delete from public.profiles
where id = (select id from auth.users where email = '<email>');
```

This removes CMS access immediately. To also remove the login itself, go to **Authentication** → **Users**, open the user's menu and choose **Delete user**.

## 6. Server-side session settings (once per project)

Admin access is decided by the database on every request, not by the website. `public.is_admin()` is true only while the sign-in session is still live in Supabase Auth and the user still has an admin profile. Signing out, removing the profile (section 5) or deleting the user ends admin access on the very next request, even if the browser still holds an access token. A short token lifetime keeps everything else tight too.

Set these in the Supabase Dashboard for the project. Labels move between releases; look for the closest match.

1. Go to **Authentication** → **Sessions** (on some versions the setting is under **Project Settings** → **JWT Keys**, or **Authentication** → **Settings**).
2. Set the access token (JWT) expiry to **900** seconds (15 minutes). The website refreshes the token in the background, so admins are not signed out every 15 minutes.
3. Keep **refresh token rotation** turned on. Leave the reuse interval at its default (10 seconds).
4. Optional, depending on the plan: **time-box user sessions** (for example 24 hours) and an **inactivity timeout** (for example 8 hours). These are paid-plan features and are not needed for the database check. Supabase Auth enforces them when the website refreshes its token, so a session that runs out loses admin access at the next refresh, within 15 minutes, not on the exact second. (The session's own end time, `not_after`, is only set for SSO sign-ins; the database check honours it when it is set.)
5. Save.
6. Go to **Authentication** → **Sign In / Providers** and confirm that "Allow new users to sign up" is still **off** (section 1) and that anonymous sign-ins are **off**.

The session migration (`20261122000009_session_bound_admin.sql`) checks before it changes anything that the `postgres` role can read `auth.sessions` and `auth.users` and bypasses row level security. If any of these is missing, `supabase db push` stops at that migration with an error naming the role: `is_admin()` is left unchanged and the site keeps working with the previous check (migrations listed before it in the same push may already be applied). Do not work around that error: without that access `is_admin()` would raise an error inside every public read policy and break the public site.

To check by hand after the migrations are pushed, run these in **SQL Editor**. Expected: `true` for all three.

```sql
select has_table_privilege('postgres', 'auth.sessions', 'select');
select has_table_privilege('postgres', 'auth.users', 'select');
select rolbypassrls from pg_roles where rolname = 'postgres';
```

To sign an admin out of every device at once (for example after a lost laptop), run in **SQL Editor**, replacing `<email>`. Their admin access ends on the next request:

```sql
delete from auth.sessions
where user_id = (select id from auth.users where email = '<email>');
```

If the SQL Editor refuses this, deleting the user (section 5) also ends every session.

## 7. Verify after `supabase db push`

Run these once after the developer pushes the migrations to the project.

1. In **SQL Editor**, run `select park_name, address_line from public.site_settings;`. Expected: exactly 1 row. The migration creates it; if it is missing, the push did not finish.
2. For the demo content (sample sections, experiences, attractions and gallery categories), run the contents of `supabase/seed.sql` once in the **SQL Editor**. Do not run it twice: it inserts rows.
3. Open **Advisors** → **Security Advisor**. Expect 0 errors and only the accepted security-definer warnings for `public.is_admin` and `public.submit_contact_message`. Why they are accepted is in [`deployment.md`](deployment.md) section 8. Any other warning needs a look.
4. Check ownership with `select tablename, tableowner from pg_tables where schemaname = 'public';`. Every table should be owned by `postgres`, and so should the functions (`select proname, proowner::regrole from pg_proc where pronamespace = 'public'::regnamespace;`).

## 8. Site URL and redirect URLs (once per project, and when the domain changes)

1. Go to **Authentication** → **URL Configuration**.
2. Set **Site URL** to the live address: `https://mondelos-nature-park.vercel.app`.
3. Under **Redirect URLs**, add `https://mondelos-nature-park.vercel.app/admin/**`.
4. Save. When a custom domain is added, repeat with the new address (see [`deployment.md`](deployment.md) section 10).
