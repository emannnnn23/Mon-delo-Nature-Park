begin;
select plan(15);

-- The park name drives the site header, page titles and the footer, and the
-- tagline sits under it in the footer, so both have an upper length. Lengths
-- count characters (code points), not bytes, as the admin form does.

select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.site_settings'::regclass
      and conname = 'site_settings_park_name_max_length'
      and contype = 'c'
  ),
  'site_settings has the named park name length check'
);
select ok(
  exists (
    select 1 from pg_constraint
    where conrelid = 'public.site_settings'::regclass
      and conname = 'site_settings_tagline_max_length'
      and contype = 'c'
  ),
  'site_settings has the named tagline length check'
);

-- The seeded row and the name the first migration inserts are within limits.
select ok(
  (select char_length(park_name) <= 80 and (tagline is null or char_length(tagline) <= 160)
     from public.site_settings),
  'the seeded settings row is within both limits'
);
select lives_ok(
  $q$update public.site_settings set park_name = 'Mondelos Nature Park', tagline = null$q$,
  'the park name from the first migration and an empty tagline are accepted'
);

-- Park name (as postgres) -----------------------------------------------------------
select lives_ok(
  $q$update public.site_settings set park_name = repeat('a', 80)$q$,
  'an 80-character park name is accepted'
);
select lives_ok(
  $q$update public.site_settings set park_name = repeat('ñ', 80)$q$,
  'an 80-character park name of two-byte characters is accepted (characters, not bytes)'
);
select throws_ok(
  $q$update public.site_settings set park_name = repeat('a', 81)$q$,
  '23514',
  'new row for relation "site_settings" violates check constraint "site_settings_park_name_max_length"',
  'an 81-character park name is rejected'
);
select throws_ok(
  $q$update public.site_settings set park_name = repeat('ñ', 81)$q$,
  '23514',
  'new row for relation "site_settings" violates check constraint "site_settings_park_name_max_length"',
  'an 81-character park name of two-byte characters is rejected'
);

-- Tagline (as postgres) -------------------------------------------------------------
select lives_ok(
  $q$update public.site_settings set tagline = repeat('a', 160)$q$,
  'a 160-character tagline is accepted'
);
select lives_ok(
  $q$update public.site_settings set tagline = repeat('ñ', 160)$q$,
  'a 160-character tagline of two-byte characters is accepted'
);
select throws_ok(
  $q$update public.site_settings set tagline = repeat('a', 161)$q$,
  '23514',
  'new row for relation "site_settings" violates check constraint "site_settings_tagline_max_length"',
  'a 161-character tagline is rejected'
);
select throws_ok(
  $q$update public.site_settings set tagline = repeat('ñ', 161)$q$,
  '23514',
  'new row for relation "site_settings" violates check constraint "site_settings_tagline_max_length"',
  'a 161-character tagline of two-byte characters is rejected'
);
select lives_ok(
  $q$update public.site_settings set tagline = null$q$,
  'an empty (null) tagline is accepted'
);

-- Through the admin's own session the check still applies --------------------------
select tests.create_user('limits-admin@example.test', true) as a \gset
select tests.authenticate_as(:'a');
select throws_ok(
  $q$update public.site_settings set park_name = repeat('a', 81)$q$,
  '23514',
  'new row for relation "site_settings" violates check constraint "site_settings_park_name_max_length"',
  'an admin cannot save an 81-character park name'
);
select throws_ok(
  $q$update public.site_settings set tagline = repeat('a', 161)$q$,
  '23514',
  'new row for relation "site_settings" violates check constraint "site_settings_tagline_max_length"',
  'an admin cannot save a 161-character tagline'
);
select tests.reset_role();

select * from finish();
rollback;
