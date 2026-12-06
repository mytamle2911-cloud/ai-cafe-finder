-- Read-only recovery check after a failed SQL Editor attempt.
-- Shows whether migration columns, branch data, and partner assignments
-- currently exist. This query makes no changes.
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
target_cafes AS (
    SELECT cafe.id, cafe.name, to_jsonb(cafe) AS row_data
    FROM public.cafes AS cafe
    JOIN target_names AS target ON target.name = cafe.name
),
target_partners AS (
    SELECT
        partner.id,
        partner.user_id,
        partner.cafe_id,
        partner.status,
        cafe.name AS cafe_name,
        cafe.row_data ->> 'brand_slug' AS brand_slug,
        (partner.user_id IN (SELECT id FROM target_user))
            AS is_configured_partner_account
    FROM public.cafe_partners AS partner
    JOIN target_cafes AS cafe ON cafe.id = partner.cafe_id
)
SELECT jsonb_build_object(
    'schema', jsonb_build_object(
        'brand_slug', (
            SELECT format_type(attribute.atttypid, attribute.atttypmod)
            FROM pg_attribute AS attribute
            WHERE attribute.attrelid = 'public.cafes'::regclass
              AND attribute.attname = 'brand_slug'
              AND NOT attribute.attisdropped
        ),
        'image_urls', (
            SELECT format_type(attribute.atttypid, attribute.atttypmod)
            FROM pg_attribute AS attribute
            WHERE attribute.attrelid = 'public.cafes'::regclass
              AND attribute.attname = 'image_urls'
              AND NOT attribute.attisdropped
        )
    ),
    'configured_auth_user_count', (
        SELECT COUNT(*) FROM target_user
    ),
    'target_cafes', COALESCE(
        (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'id', cafe.id,
                    'name', cafe.name,
                    'brand_slug', cafe.row_data -> 'brand_slug',
                    'address', cafe.row_data -> 'address',
                    'latitude', cafe.row_data -> 'latitude',
                    'longitude', cafe.row_data -> 'longitude',
                    'opening_hours', cafe.row_data -> 'opening_hours',
                    'image_url', cafe.row_data -> 'image_url',
                    'image_urls', cafe.row_data -> 'image_urls'
                )
                ORDER BY cafe.name
            )
            FROM target_cafes AS cafe
        ),
        '[]'::JSONB
    ),
    'target_cafe_row_count', (
        SELECT COUNT(*)
        FROM public.cafes AS cafe
        JOIN target_names AS target ON target.name = cafe.name
    ),
    'brand_slug_every_half_count', (
        SELECT COUNT(*)
        FROM public.cafes AS cafe
        WHERE to_jsonb(cafe) ->> 'brand_slug' = 'every-half'
    ),
    'duplicate_target_cafe_names', COALESCE(
        (
            SELECT jsonb_agg(duplicates.name)
            FROM (
                SELECT cafe.name
                FROM public.cafes AS cafe
                JOIN target_names AS target ON target.name = cafe.name
                GROUP BY cafe.name
                HAVING COUNT(*) > 1
            ) AS duplicates
        ),
        '[]'::JSONB
    ),
    'target_partner_relationships', COALESCE(
        (
            SELECT jsonb_agg(
                jsonb_build_object(
                    'id', partner.id,
                    'cafe_name', partner.cafe_name,
                    'status', partner.status,
                    'is_configured_partner_account',
                    partner.is_configured_partner_account
                )
                ORDER BY partner.cafe_name, partner.id
            )
            FROM target_partners AS partner
        ),
        '[]'::JSONB
    ),
    'configured_partner_target_relationship_count', (
        SELECT COUNT(*)
        FROM target_partners
        WHERE is_configured_partner_account
    ),
    'configured_partner_approved_target_relationship_count', (
        SELECT COUNT(*)
        FROM target_partners
        WHERE is_configured_partner_account
          AND status = 'approved'
    ),
    'duplicate_configured_partner_cafe_relationships', COALESCE(
        (
            SELECT jsonb_agg(duplicates.cafe_id)
            FROM (
                SELECT partner.cafe_id
                FROM target_partners AS partner
                WHERE partner.is_configured_partner_account
                GROUP BY partner.cafe_id
                HAVING COUNT(*) > 1
            ) AS duplicates
        ),
        '[]'::JSONB
    )
) AS recovery_state;

COMMIT;
