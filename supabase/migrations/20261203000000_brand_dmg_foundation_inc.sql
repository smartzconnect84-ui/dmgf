-- Rename the organisation to "DMG FOUNDATION, INC." everywhere it is stored.
-- Safe to run more than once: every statement only rewrites brand tokens.

BEGIN;

-- CMS copy: page titles, meta descriptions, headings, bios and quotes.
UPDATE public.content_blocks
SET value = replace(
              replace(
                replace(value, 'Deesire Moore Grace Foundation', 'DMG FOUNDATION, INC.'),
                'DMGF', 'DMG'),
              'INC..', 'INC.')
WHERE value LIKE '%DMGF%'
   OR value LIKE '%Deesire Moore Grace%'
   OR value LIKE '%INC..%';

-- Drop the now redundant acronym after the full legal name.
UPDATE public.content_blocks
SET value = replace(value, 'DMG FOUNDATION, INC. (DMG)', 'DMG FOUNDATION, INC.')
WHERE value LIKE '%DMG FOUNDATION, INC. (DMG)%';

-- Header lockup: DMG FOUNDATION, INC. / INC. · LIBERIA
UPDATE public.content_blocks SET value = 'DMG FOUNDATION, INC.'
WHERE page = 'header' AND block_key = 'header_brand_name';
UPDATE public.content_blocks SET value = 'INC. · Liberia'
WHERE page = 'header' AND block_key = 'header_brand_sub';

-- Footer lockup: DMG FOUNDATION, INC. / INC. · LIBERIA
UPDATE public.content_blocks SET value = 'DMG '
WHERE page = 'footer' AND block_key = 'footer_brand_name';
UPDATE public.content_blocks SET value = 'FOUNDATION, INC.'
WHERE page = 'footer' AND block_key = 'footer_brand_highlight';
UPDATE public.content_blocks SET value = 'INC. · Liberia'
WHERE page = 'footer' AND block_key = 'footer_brand_sub';

-- Rotating homepage banners.
UPDATE public.hero_banners
SET body = replace(
             replace(body, 'Deesire Moore Grace Foundation', 'DMG FOUNDATION, INC.'),
             'DMGF', 'DMG')
WHERE body LIKE '%DMGF%' OR body LIKE '%Deesire Moore Grace%';

-- Site identity.
UPDATE public.site_settings
SET site_name = 'DMG FOUNDATION, INC.',
    short_name = 'DMG'
WHERE id = 1;

COMMIT;
