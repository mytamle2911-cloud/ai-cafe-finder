BEGIN;

ALTER TABLE public.cafes
    ADD COLUMN IF NOT EXISTS brand_slug TEXT,
    ADD COLUMN IF NOT EXISTS image_urls TEXT[];

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM public.cafes
        WHERE name = 'Every Half Coffee Roasters – Tú Xương'
          AND brand_slug IS NOT NULL
          AND brand_slug <> 'every-half'
    ) THEN
        RAISE EXCEPTION
            'The existing Every Half Tú Xương café has a conflicting brand_slug.';
    END IF;
END;
$$;

UPDATE public.cafes
SET brand_slug = 'every-half'
WHERE name = 'Every Half Coffee Roasters – Tú Xương'
  AND brand_slug IS NULL;

COMMENT ON COLUMN public.cafes.brand_slug IS
    'Optional shared identifier for grouping branches of one café brand; NULL keeps a café independent.';

COMMENT ON COLUMN public.cafes.image_urls IS
    'Branch-specific image carousel paths in display order; image_url remains the primary-image fallback.';

COMMIT;
