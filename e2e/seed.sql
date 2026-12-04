-- Extra rows the smoke tests need, applied to the CI database only (never to a
-- real project): supabase/seed.sql has no gallery photos, so the gallery page
-- would show its "coming soon" tile and the lightbox could not be tested.
-- The photo is flagged is_sample and its image file does not exist; opening the
-- viewer does not depend on the file loading.
with new_media as (
  insert into public.media
    (storage_base_path, alt_text, width, height, variants, original_filename)
  values
    ('e2e', 'Sample photo for the end-to-end tests', 1200, 800,
     '{"480": "e2e/sample-480.webp", "1200": "e2e/sample-1200.webp"}',
     'sample.webp')
  returning id
)
insert into public.gallery_images
  (media_id, category_id, caption, is_featured, is_published, sort_order, is_sample)
select new_media.id,
       (select id from public.gallery_categories where slug = 'landscapes'),
       'Sample photo for the end-to-end tests.',
       false, true, 1, true
from new_media;

-- Two reviews so the home page renders its testimonial slider, which the
-- keyboard checks in e2e/a11y.spec.ts need (supabase/seed.sql has none, by
-- design: reviews are never made up). These rows exist in the CI database only
-- and say so; they are not shown anywhere real.
insert into public.testimonials
  (author_name, quote, rating, source, is_published, sort_order)
values
  ('End-to-end test A',
   'Placeholder review used only by the end-to-end tests.',
   5, 'direct', true, 1),
  ('End-to-end test B',
   'A second placeholder review used only by the end-to-end tests.',
   5, 'direct', true, 2);
