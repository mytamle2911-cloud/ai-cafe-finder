BEGIN;

LOCK TABLE public.cafes IN SHARE ROW EXCLUSIVE MODE;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM public.cafes
        WHERE name IN (
            'Every Half Coffee Roasters – Phạm Ngọc Thạch',
            'Every Half Coffee Roasters – Thảo Điền'
        )
          AND brand_slug IS NOT NULL
          AND brand_slug <> 'every-half'
    ) THEN
        RAISE EXCEPTION
            'A target Every Half branch name already exists with a different brand_slug.';
    END IF;
END;
$$;

UPDATE public.cafes
SET brand_slug = 'every-half'
WHERE name IN (
    'Every Half Coffee Roasters – Tú Xương',
    'Every Half Coffee Roasters – Phạm Ngọc Thạch',
    'Every Half Coffee Roasters – Thảo Điền'
)
  AND brand_slug IS NULL;

DO $$
BEGIN
    IF EXISTS (
        SELECT name
        FROM public.cafes
        WHERE name IN (
            'Every Half Coffee Roasters – Tú Xương',
            'Every Half Coffee Roasters – Phạm Ngọc Thạch',
            'Every Half Coffee Roasters – Thảo Điền'
        )
          AND brand_slug = 'every-half'
        GROUP BY name
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION
            'Duplicate Every Half branch rows already exist; resolve them before seeding.';
    END IF;
END;
$$;

UPDATE public.cafes
SET image_url = COALESCE(image_url, '/cafes/everyhalf.JPG'),
    image_urls = CASE
        WHEN image_urls IS NULL OR cardinality(image_urls) = 0
            THEN ARRAY[COALESCE(image_url, '/cafes/everyhalf.JPG')]::TEXT[]
        ELSE image_urls
    END
WHERE name = 'Every Half Coffee Roasters – Tú Xương'
  AND brand_slug = 'every-half';

WITH target_branches (
    name,
    address,
    latitude,
    longitude,
    opening_hours,
    image_url,
    image_urls
) AS (
    VALUES
        (
            'Every Half Coffee Roasters – Phạm Ngọc Thạch',
            '32 Phạm Ngọc Thạch, Xuân Hòa, TP.HCM',
            10.784758::DOUBLE PRECISION,
            106.6939609::DOUBLE PRECISION,
            '{"monday":"07:00-21:30","tuesday":"07:00-21:30","wednesday":"07:00-21:30","thursday":"07:00-21:30","friday":"07:00-21:30","saturday":"07:00-21:30","sunday":"07:00-21:30"}'::JSONB,
            '/cafes/everyhalf-pnt1.webp',
            ARRAY[
                '/cafes/everyhalf-pnt1.webp',
                '/cafes/everyhalf-pnt2.webp',
                '/cafes/everyhalf-pnt3.webp'
            ]::TEXT[]
        ),
        (
            'Every Half Coffee Roasters – Thảo Điền',
            '01 Đường số 10, An Khánh, TP.HCM',
            10.8041243::DOUBLE PRECISION,
            106.7448822::DOUBLE PRECISION,
            '{"monday":"07:00-21:30","tuesday":"07:00-21:30","wednesday":"07:00-21:30","thursday":"07:00-21:30","friday":"07:00-21:30","saturday":"07:00-21:30","sunday":"07:00-21:30"}'::JSONB,
            '/cafes/everyhalf-td1.webp',
            ARRAY[
                '/cafes/everyhalf-td1.webp',
                '/cafes/everyhalf-td2.webp',
                '/cafes/everyhalf-td3.webp',
                '/cafes/everyhalf-td4.webp'
            ]::TEXT[]
        )
)
INSERT INTO public.cafes (
    name,
    address,
    brand_slug,
    latitude,
    longitude,
    opening_hours,
    image_url,
    image_urls
)
SELECT
    branch.name,
    branch.address,
    'every-half',
    branch.latitude,
    branch.longitude,
    branch.opening_hours,
    branch.image_url,
    branch.image_urls
FROM target_branches AS branch
WHERE NOT EXISTS (
    SELECT 1
    FROM public.cafes AS existing
    WHERE existing.name = branch.name
      AND existing.brand_slug = 'every-half'
);

UPDATE public.cafes AS existing
SET address = branch.address,
    brand_slug = 'every-half',
    latitude = branch.latitude,
    longitude = branch.longitude,
    opening_hours = branch.opening_hours,
    image_url = branch.image_url,
    image_urls = branch.image_urls
FROM (
    VALUES
        (
            'Every Half Coffee Roasters – Phạm Ngọc Thạch',
            '32 Phạm Ngọc Thạch, Xuân Hòa, TP.HCM',
            10.784758::DOUBLE PRECISION,
            106.6939609::DOUBLE PRECISION,
            '{"monday":"07:00-21:30","tuesday":"07:00-21:30","wednesday":"07:00-21:30","thursday":"07:00-21:30","friday":"07:00-21:30","saturday":"07:00-21:30","sunday":"07:00-21:30"}'::JSONB,
            '/cafes/everyhalf-pnt1.webp',
            ARRAY[
                '/cafes/everyhalf-pnt1.webp',
                '/cafes/everyhalf-pnt2.webp',
                '/cafes/everyhalf-pnt3.webp'
            ]::TEXT[]
        ),
        (
            'Every Half Coffee Roasters – Thảo Điền',
            '01 Đường số 10, An Khánh, TP.HCM',
            10.8041243::DOUBLE PRECISION,
            106.7448822::DOUBLE PRECISION,
            '{"monday":"07:00-21:30","tuesday":"07:00-21:30","wednesday":"07:00-21:30","thursday":"07:00-21:30","friday":"07:00-21:30","saturday":"07:00-21:30","sunday":"07:00-21:30"}'::JSONB,
            '/cafes/everyhalf-td1.webp',
            ARRAY[
                '/cafes/everyhalf-td1.webp',
                '/cafes/everyhalf-td2.webp',
                '/cafes/everyhalf-td3.webp',
                '/cafes/everyhalf-td4.webp'
            ]::TEXT[]
        )
) AS branch(name, address, latitude, longitude, opening_hours, image_url, image_urls)
WHERE existing.name = branch.name
  AND existing.brand_slug = 'every-half';

DO $$
BEGIN
    IF (
        SELECT COUNT(*)
        FROM public.cafes
        WHERE name IN (
            'Every Half Coffee Roasters – Tú Xương',
            'Every Half Coffee Roasters – Phạm Ngọc Thạch',
            'Every Half Coffee Roasters – Thảo Điền'
        )
          AND brand_slug = 'every-half'
    ) <> 3 THEN
        RAISE EXCEPTION
            'Expected exactly three Every Half branches after the seed.';
    END IF;
END;
$$;

COMMIT;
