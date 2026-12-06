BEGIN;

-- Replace this safe placeholder in a local, uncommitted copy with your own
-- Supabase Auth user UUID before running the seed.
SET LOCAL app.partner_user_id = '00000000-0000-0000-0000-000000000000';

LOCK TABLE public.cafe_partners IN SHARE ROW EXCLUSIVE MODE;

DO $$
DECLARE
    v_user_id UUID;
    v_user_count INTEGER;
    v_source_count INTEGER;
    v_source RECORD;
    v_branch RECORD;
    v_branch_count INTEGER;
    v_assignment_count INTEGER;
    v_existing_status TEXT;
BEGIN
    v_user_id := NULLIF(
        current_setting('app.partner_user_id', true),
        ''
    )::UUID;

    IF v_user_id IS NULL
       OR v_user_id = '00000000-0000-0000-0000-000000000000'::UUID THEN
        RAISE EXCEPTION
            'Replace the safe app.partner_user_id placeholder with your own Supabase Auth user UUID before running this seed.';
    END IF;

    SELECT COUNT(*)
    INTO v_user_count
    FROM auth.users
    WHERE id = v_user_id;

    IF v_user_count <> 1 THEN
        RAISE EXCEPTION
            'Expected exactly one Supabase Auth user for app.partner_user_id; found %.',
            v_user_count;
    END IF;

    SELECT COUNT(*)
    INTO v_source_count
    FROM public.cafe_partners AS cp
    JOIN public.cafes AS cafe ON cafe.id = cp.cafe_id
    WHERE cp.user_id = v_user_id
      AND cp.status = 'approved'
      AND cafe.name = 'Every Half Coffee Roasters – Tú Xương'
      AND cafe.brand_slug = 'every-half';

    IF v_source_count <> 1 THEN
        RAISE EXCEPTION
            'Expected exactly one approved Every Half Tú Xương partner relationship; found %.',
            v_source_count;
    END IF;

    SELECT cp.full_name, cp.phone, cp.position
    INTO v_source
    FROM public.cafe_partners AS cp
    JOIN public.cafes AS cafe ON cafe.id = cp.cafe_id
    WHERE cp.user_id = v_user_id
      AND cp.status = 'approved'
      AND cafe.name = 'Every Half Coffee Roasters – Tú Xương'
      AND cafe.brand_slug = 'every-half';

    FOR v_branch IN
        SELECT id, name, address
        FROM public.cafes
        WHERE brand_slug = 'every-half'
          AND name IN (
              'Every Half Coffee Roasters – Phạm Ngọc Thạch',
              'Every Half Coffee Roasters – Thảo Điền'
          )
    LOOP
        SELECT COUNT(*), MIN(status)
        INTO v_assignment_count, v_existing_status
        FROM public.cafe_partners
        WHERE user_id = v_user_id
          AND cafe_id = v_branch.id;

        IF v_assignment_count > 1 THEN
            RAISE EXCEPTION
                'Duplicate partner relationships exist for branch "%".',
                v_branch.name;
        ELSIF v_assignment_count = 1 THEN
            IF v_existing_status <> 'approved' THEN
                RAISE EXCEPTION
                    'An existing non-approved relationship exists for branch "%"; it was not changed.',
                    v_branch.name;
            END IF;
        ELSE
            INSERT INTO public.cafe_partners (
                user_id,
                cafe_id,
                full_name,
                phone,
                cafe_name,
                cafe_address,
                position,
                application_type,
                status,
                rejection_reason
            )
            VALUES (
                v_user_id,
                v_branch.id,
                v_source.full_name,
                v_source.phone,
                v_branch.name,
                v_branch.address,
                v_source.position,
                'existing_cafe',
                'approved',
                NULL
            );
        END IF;
    END LOOP;

    SELECT COUNT(*)
    INTO v_branch_count
    FROM public.cafes
    WHERE brand_slug = 'every-half'
      AND name IN (
          'Every Half Coffee Roasters – Phạm Ngọc Thạch',
          'Every Half Coffee Roasters – Thảo Điền'
      );

    IF v_branch_count <> 2 THEN
        RAISE EXCEPTION
            'Expected both new Every Half branches before assigning partner access; found %.',
            v_branch_count;
    END IF;
END;
$$;

COMMIT;
