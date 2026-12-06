-- Read-only verification after 004_every_half_atomic_setup.sql succeeds.
-- jsonb row access keeps the checks runnable even when a new column is absent;
-- absent or NULL required values evaluate to FALSE.
-- Replace this safe placeholder in a local, uncommitted copy with your own
-- Supabase Auth user UUID before running the script.
BEGIN;
SET LOCAL app.partner_user_id = '00000000-0000-0000-0000-000000000000';

DO $$
BEGIN
    IF current_setting('app.partner_user_id', true) IS NULL
       OR current_setting('app.partner_user_id', true)
            = '00000000-0000-0000-0000-000000000000' THEN
        RAISE EXCEPTION
            'Replace the safe app.partner_user_id placeholder with your own Supabase Auth user UUID before running this check.';
    END IF;
END;
$$;

WITH target_names(name) AS (
    VALUES
        ('Every Half Coffee Roasters – Tú Xương'),
        ('Every Half Coffee Roasters – Phạm Ngọc Thạch'),
        ('Every Half Coffee Roasters – Thảo Điền')
),
target_user AS (
    SELECT id
    FROM auth.users
    WHERE id = current_setting('app.partner_user_id', true)::UUID
),
all_branches AS (
    SELECT cafe.id, cafe.name, to_jsonb(cafe) AS row_data
    FROM public.cafes AS cafe
    WHERE to_jsonb(cafe) ->> 'brand_slug' = 'every-half'
),
target_branches AS (
    SELECT cafe.id, cafe.name, cafe.row_data
    FROM all_branches AS cafe
    WHERE cafe.name IN (
        'Every Half Coffee Roasters – Phạm Ngọc Thạch',
        'Every Half Coffee Roasters – Thảo Điền'
    )
),
partner_rows AS (
    SELECT partner.cafe_id, partner.status
    FROM public.cafe_partners AS partner
    JOIN target_user AS account ON account.id = partner.user_id
    JOIN all_branches AS cafe ON cafe.id = partner.cafe_id
),
duplicate_target_names AS (
    SELECT cafe.name
    FROM public.cafes AS cafe
    JOIN target_names AS target ON target.name = cafe.name
    GROUP BY cafe.name
    HAVING COUNT(*) > 1
),
duplicate_partner_branches AS (
    SELECT partner.cafe_id
    FROM public.cafe_partners AS partner
    JOIN target_user AS account ON account.id = partner.user_id
    JOIN all_branches AS cafe ON cafe.id = partner.cafe_id
    GROUP BY partner.cafe_id
    HAVING COUNT(*) > 1
)
SELECT
    COALESCE((
        SELECT format_type(attribute.atttypid, attribute.atttypmod)
        FROM pg_attribute AS attribute
        WHERE attribute.attrelid = 'public.cafes'::regclass
          AND attribute.attname = 'brand_slug'
          AND NOT attribute.attisdropped
    ) = 'text', FALSE) AS brand_slug_type_ok,
    COALESCE((
        SELECT format_type(attribute.atttypid, attribute.atttypmod)
        FROM pg_attribute AS attribute
        WHERE attribute.attrelid = 'public.cafes'::regclass
          AND attribute.attname = 'image_urls'
          AND NOT attribute.attisdropped
    ) = 'text[]', FALSE) AS image_urls_type_ok,
    (SELECT COUNT(*) FROM all_branches) = 3
        AS exactly_three_branded_cafes,
    (
        SELECT COUNT(*)
        FROM public.cafes AS cafe
        JOIN target_names AS target ON target.name = cafe.name
    ) = 3
    AND NOT EXISTS (SELECT 1 FROM duplicate_target_names)
        AS exactly_one_row_per_target_branch,
    (
        SELECT COUNT(*) = 2
           AND COALESCE(
               BOOL_AND(
                   COALESCE(
                       CASE cafe.name
                           WHEN 'Every Half Coffee Roasters – Phạm Ngọc Thạch' THEN
                               cafe.row_data ->> 'brand_slug' = 'every-half'
                               AND cafe.row_data ->> 'address'
                                   = '32 Phạm Ngọc Thạch, Xuân Hòa, TP.HCM'
                               AND (cafe.row_data ->> 'latitude')::DOUBLE PRECISION
                                   = 10.784758::DOUBLE PRECISION
                               AND (cafe.row_data ->> 'longitude')::DOUBLE PRECISION
                                   = 106.6939609::DOUBLE PRECISION
                               AND cafe.row_data -> 'opening_hours'
                                   = jsonb_build_object(
                                       'monday', '07:00-21:30',
                                       'tuesday', '07:00-21:30',
                                       'wednesday', '07:00-21:30',
                                       'thursday', '07:00-21:30',
                                       'friday', '07:00-21:30',
                                       'saturday', '07:00-21:30',
                                       'sunday', '07:00-21:30'
                                   )
                               AND cafe.row_data ->> 'image_url'
                                   = '/cafes/everyhalf-pnt1.webp'
                               AND cafe.row_data -> 'image_urls'
                                   = to_jsonb(ARRAY[
                                       '/cafes/everyhalf-pnt1.webp',
                                       '/cafes/everyhalf-pnt2.webp',
                                       '/cafes/everyhalf-pnt3.webp'
                                   ]::TEXT[])
                           WHEN 'Every Half Coffee Roasters – Thảo Điền' THEN
                               cafe.row_data ->> 'brand_slug' = 'every-half'
                               AND cafe.row_data ->> 'address'
                                   = '01 Đường số 10, An Khánh, TP.HCM'
                               AND (cafe.row_data ->> 'latitude')::DOUBLE PRECISION
                                   = 10.8041243::DOUBLE PRECISION
                               AND (cafe.row_data ->> 'longitude')::DOUBLE PRECISION
                                   = 106.7448822::DOUBLE PRECISION
                               AND cafe.row_data -> 'opening_hours'
                                   = jsonb_build_object(
                                       'monday', '07:00-21:30',
                                       'tuesday', '07:00-21:30',
                                       'wednesday', '07:00-21:30',
                                       'thursday', '07:00-21:30',
                                       'friday', '07:00-21:30',
                                       'saturday', '07:00-21:30',
                                       'sunday', '07:00-21:30'
                                   )
                               AND cafe.row_data ->> 'image_url'
                                   = '/cafes/everyhalf-td1.webp'
                               AND cafe.row_data -> 'image_urls'
                                   = to_jsonb(ARRAY[
                                       '/cafes/everyhalf-td1.webp',
                                       '/cafes/everyhalf-td2.webp',
                                       '/cafes/everyhalf-td3.webp',
                                       '/cafes/everyhalf-td4.webp'
                                   ]::TEXT[])
                           ELSE FALSE
                       END,
                       FALSE
                   )
               ),
               FALSE
           )
        FROM target_branches AS cafe
    ) AS both_new_branches_match_all_required_values,
    (SELECT COUNT(*) FROM target_user) = 1
        AS exactly_one_target_auth_user,
    (
        SELECT COUNT(*) FROM partner_rows
    ) = 3
    AND (
        SELECT COUNT(*)
        FROM partner_rows
        WHERE status = 'approved'
    ) = 3 AS exactly_three_approved_branch_relationships,
    NOT EXISTS (
        SELECT 1 FROM duplicate_partner_branches
    ) AS no_duplicate_partner_relationships,
    (
        SELECT COUNT(*)
        FROM public.cafe_partners AS partner
        JOIN target_user AS account ON account.id = partner.user_id
        JOIN all_branches AS cafe ON cafe.id = partner.cafe_id
        WHERE partner.status IS DISTINCT FROM 'approved'
    ) = 0 AS no_unapproved_every_half_relationships;

COMMIT;
