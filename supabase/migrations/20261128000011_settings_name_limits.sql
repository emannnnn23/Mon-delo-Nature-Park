-- Upper length limits for the park name and the tagline.
--
-- The park name now drives the site header, page titles and the footer, and
-- the tagline sits under it in the footer, so a very long value would break
-- the layout and search-result titles. Lengths count characters (code
-- points), as the admin form does. The existing checks (park name not blank)
-- stay as they are. The row in use ('Mondelos Nature Park', no tagline)
-- satisfies both; adding a constraint checks every existing row, so a longer
-- saved value would stop this migration instead of slipping through.

alter table public.site_settings
  add constraint site_settings_park_name_max_length
  check (char_length(park_name) <= 80);

alter table public.site_settings
  add constraint site_settings_tagline_max_length
  check (tagline is null or char_length(tagline) <= 160);
