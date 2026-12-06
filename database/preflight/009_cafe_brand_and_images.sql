-- Read-only preflight for migration 009 and the subsequent Every Half seeds.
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

SELECT
    to_regclass('public.cafes') IS NOT NULL AS cafes_table_exists,
    EXISTS (
        SELECT 1
        FROM pg_attribute
        WHERE attrelid = 'public.cafes'::regclass
          AND attname = 'image_url'
          AND NOT attisdropped
    ) AS legacy_image_url_exists,
    EXISTS (
        SELECT 1
        FROM pg_attribute
        WHERE attrelid = 'public.cafes'::regclass
          AND attname = 'latitude'
          AND NOT attisdropped
    ) AS latitude_column_exists,
    EXISTS (
        SELECT 1
        FROM pg_attribute
        WHERE attrelid = 'public.cafes'::regclass
          AND attname = 'longitude'
          AND NOT attisdropped
    ) AS longitude_column_exists,
    EXISTS (
        SELECT 1
        FROM pg_attribute
        WHERE attrelid = 'public.cafes'::regclass
          AND attname = 'opening_hours'
          AND NOT attisdropped
    ) AS opening_hours_column_exists,
    EXISTS (
        SELECT 1
        FROM pg_class
        WHERE oid = 'public.cafes'::regclass
          AND relrowsecurity
    ) AS cafes_rls_enabled,
    EXISTS (
        SELECT 1
        FROM pg_class
        WHERE oid = 'public.cafe_partners'::regclass
          AND relrowsecurity
    ) AS cafe_partners_rls_enabled,
    EXISTS (
        SELECT 1
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'cafes'
          AND cmd = 'SELECT'
          AND roles @> ARRAY['anon']::NAME[]
    ) AS public_cafe_select_policy_exists,
    EXISTS (
        SELECT 1
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'cafe_partners'
          AND policyname = 'Partners can view own applications'
          AND cmd = 'SELECT'
          AND roles @> ARRAY['authenticated']::NAME[]
    ) AS own_partner_application_policy_exists,
    (
        SELECT COUNT(*)
        FROM auth.users
        WHERE id = current_setting('app.partner_user_id', true)::UUID
    ) AS configured_auth_user_count,
    (
        SELECT COUNT(*)
        FROM public.cafe_partners AS cp
        JOIN public.cafes AS cafe ON cafe.id = cp.cafe_id
        JOIN auth.users AS users ON users.id = cp.user_id
        WHERE users.id = current_setting('app.partner_user_id', true)::UUID
          AND cafe.name = 'Every Half Coffee Roasters – Tú Xương'
          AND cp.status = 'approved'
    ) AS approved_tu_xuong_relationship_count,
    (
        SELECT COUNT(*)
        FROM public.cafes
        WHERE name IN (
            'Every Half Coffee Roasters – Tú Xương',
            'Every Half Coffee Roasters – Phạm Ngọc Thạch',
            'Every Half Coffee Roasters – Thảo Điền'
        )
    ) AS existing_target_name_rows,
    (
        SELECT COUNT(*)
        FROM (
            SELECT name
            FROM public.cafes
            WHERE name IN (
                'Every Half Coffee Roasters – Tú Xương',
                'Every Half Coffee Roasters – Phạm Ngọc Thạch',
                'Every Half Coffee Roasters – Thảo Điền'
            )
            GROUP BY name
            HAVING COUNT(*) > 1
        ) AS duplicate_names
    ) AS duplicate_target_name_groups;

COMMIT;
