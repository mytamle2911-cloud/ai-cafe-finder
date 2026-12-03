ALTER TABLE public.seats
    ADD COLUMN table_type TEXT,
    ADD COLUMN location_type TEXT,
    ADD COLUMN purposes TEXT[],
    ADD COLUMN special_features TEXT[];

ALTER TABLE public.seats
    ADD CONSTRAINT seats_table_type_check
        CHECK (
            table_type IS NULL
            OR table_type IN ('standard', 'sofa', 'bar', 'communal')
        ),
    ADD CONSTRAINT seats_location_type_check
        CHECK (
            location_type IS NULL
            OR location_type IN ('indoor', 'outdoor', 'semi_outdoor')
        ),
    ADD CONSTRAINT seats_purposes_check
        CHECK (
            purposes IS NULL
            OR (
                array_position(purposes, NULL) IS NULL
                AND purposes <@ ARRAY[
                    'studying',
                    'working',
                    'chatting',
                    'group_meetings',
                    'relaxing',
                    'dating'
                ]::TEXT[]
            )
        ),
    ADD CONSTRAINT seats_special_features_check
        CHECK (
            special_features IS NULL
            OR (
                array_position(special_features, NULL) IS NULL
                AND special_features <@ ARRAY[
                    'window_side',
                    'quiet_corner',
                    'privacy',
                    'nice_view',
                    'natural_light',
                    'balcony',
                    'air_conditioning',
                    'covered_seating'
                ]::TEXT[]
            )
        );

DO $$
DECLARE
    v_cafe_id_attnum SMALLINT;
    v_seat_number_attnum SMALLINT;
BEGIN
    SELECT attnum INTO v_cafe_id_attnum
    FROM pg_attribute
    WHERE attrelid = 'public.seats'::regclass
      AND attname = 'cafe_id'
      AND NOT attisdropped;

    SELECT attnum INTO v_seat_number_attnum
    FROM pg_attribute
    WHERE attrelid = 'public.seats'::regclass
      AND attname = 'seat_number'
      AND NOT attisdropped;

    IF EXISTS (
        SELECT 1
        FROM public.seats
        GROUP BY cafe_id, seat_number
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION
            'Duplicate table codes exist within a café. Resolve them before applying migration 008.';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM pg_index AS i
        WHERE i.indrelid = 'public.seats'::regclass
          AND i.indisunique
          AND i.indpred IS NULL
          AND i.indexprs IS NULL
          AND i.indnkeyatts = 2
          AND i.indnatts = 2
          AND i.indkey[0] = v_cafe_id_attnum
          AND i.indkey[1] = v_seat_number_attnum
    ) THEN
        CREATE UNIQUE INDEX seats_cafe_table_code_unique_idx
            ON public.seats (cafe_id, seat_number);
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_cafe_tables(
    p_cafe_id UUID,
    p_tables JSONB
)
RETURNS SETOF public.seats
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_item JSONB;
    v_seat_number TEXT;
    v_table_type TEXT;
    v_location_type TEXT;
    v_capacity INTEGER;
    v_purposes TEXT[];
    v_special_features TEXT[];
    v_suitable_for TEXT[];
    v_seat public.seats%ROWTYPE;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication is required.'
            USING ERRCODE = '28000';
    END IF;

    IF p_tables IS NULL
       OR jsonb_typeof(p_tables) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Provide between 1 and 50 tables.'
            USING ERRCODE = '22023';
    END IF;
    IF jsonb_array_length(p_tables) NOT BETWEEN 1 AND 50 THEN
        RAISE EXCEPTION 'Provide between 1 and 50 tables.'
            USING ERRCODE = '22023';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.cafe_partners AS cp
        WHERE cp.user_id = v_user_id
          AND cp.cafe_id = p_cafe_id
          AND cp.status = 'approved'
    ) THEN
        RAISE EXCEPTION 'Approved partner access to this café is required.'
            USING ERRCODE = '42501';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM jsonb_to_recordset(p_tables) AS item(seat_number TEXT)
        GROUP BY btrim(item.seat_number)
        HAVING COUNT(*) > 1
    ) THEN
        RAISE EXCEPTION 'Table codes must be unique within this batch.'
            USING ERRCODE = '23505';
    END IF;

    FOR v_item IN SELECT value FROM jsonb_array_elements(p_tables)
    LOOP
        v_seat_number := btrim(v_item->>'seat_number');
        v_table_type := v_item->>'table_type';
        v_location_type := v_item->>'location_type';
        v_capacity := (v_item->>'capacity')::INTEGER;
        v_purposes := ARRAY(
            SELECT jsonb_array_elements_text(COALESCE(v_item->'purposes', '[]'::JSONB))
        );
        v_special_features := ARRAY(
            SELECT jsonb_array_elements_text(COALESCE(v_item->'special_features', '[]'::JSONB))
        );
        v_suitable_for := ARRAY(
            SELECT jsonb_array_elements_text(COALESCE(v_item->'suitable_for', '[]'::JSONB))
        );

        IF v_seat_number IS NULL OR length(v_seat_number) NOT BETWEEN 1 AND 20 THEN
            RAISE EXCEPTION 'Each table requires a code of 1 to 20 characters.'
                USING ERRCODE = '22023';
        END IF;
        IF v_table_type IS NULL
           OR v_table_type NOT IN ('standard', 'sofa', 'bar', 'communal') THEN
            RAISE EXCEPTION 'Unsupported table type.'
                USING ERRCODE = '22023';
        END IF;
        IF v_location_type IS NULL
           OR v_location_type NOT IN ('indoor', 'outdoor', 'semi_outdoor') THEN
            RAISE EXCEPTION 'Unsupported table location.'
                USING ERRCODE = '22023';
        END IF;
        IF v_capacity IS NULL OR v_capacity <= 0 THEN
            RAISE EXCEPTION 'Capacity must be a positive integer.'
                USING ERRCODE = '22023';
        END IF;
        IF EXISTS (
            SELECT 1
            FROM unnest(v_purposes) AS purpose
            WHERE purpose IS NULL OR purpose NOT IN (
                'studying', 'working', 'chatting',
                'group_meetings', 'relaxing', 'dating'
            )
        ) OR EXISTS (
            SELECT 1
            FROM unnest(v_special_features) AS feature
            WHERE feature IS NULL OR feature NOT IN (
                'window_side', 'quiet_corner', 'privacy', 'nice_view',
                'natural_light', 'balcony', 'air_conditioning',
                'covered_seating'
            )
        ) THEN
            RAISE EXCEPTION 'Unsupported table purpose or special feature.'
                USING ERRCODE = '22023';
        END IF;

        INSERT INTO public.seats (
            cafe_id,
            seat_number,
            seat_type,
            capacity,
            table_type,
            location_type,
            purposes,
            special_features,
            table_shape,
            table_size,
            laptop_friendly,
            has_power_outlet,
            suitable_for,
            occupancy_status
        )
        VALUES (
            p_cafe_id,
            v_seat_number,
            v_table_type,
            v_capacity,
            v_table_type,
            v_location_type,
            v_purposes,
            v_special_features,
            NULLIF(v_item->>'table_shape', ''),
            NULLIF(v_item->>'table_size', ''),
            (v_item->>'laptop_friendly')::BOOLEAN,
            (v_item->>'has_power_outlet')::BOOLEAN,
            v_suitable_for,
            'unknown'
        )
        RETURNING * INTO v_seat;

        RETURN NEXT v_seat;
    END LOOP;
END;
$$;

DROP FUNCTION public.get_public_cafe_availability(UUID);

CREATE FUNCTION public.get_public_cafe_availability(p_cafe_id UUID)
RETURNS TABLE (
    id UUID,
    cafe_id UUID,
    seat_number VARCHAR(20),
    seat_type VARCHAR(50),
    capacity INTEGER,
    created_at TIMESTAMPTZ,
    table_shape TEXT,
    table_size TEXT,
    laptop_friendly BOOLEAN,
    has_power_outlet BOOLEAN,
    suitable_for TEXT[],
    occupancy_status TEXT,
    status_updated_at TIMESTAMPTZ,
    is_active BOOLEAN,
    table_type TEXT,
    location_type TEXT,
    purposes TEXT[],
    special_features TEXT[]
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
    SELECT
        s.id,
        s.cafe_id,
        s.seat_number,
        s.seat_type,
        s.capacity,
        s.created_at,
        s.table_shape,
        s.table_size,
        s.laptop_friendly,
        s.has_power_outlet,
        s.suitable_for,
        s.occupancy_status,
        s.status_updated_at,
        s.is_active,
        s.table_type,
        s.location_type,
        s.purposes,
        s.special_features
    FROM public.seats AS s
    WHERE s.cafe_id = p_cafe_id
      AND s.is_active
      AND s.occupancy_status = 'available'
      AND NOT EXISTS (
          SELECT 1
          FROM public.reservations AS r
          WHERE r.seat_id = s.id
            AND r.status IN ('pending', 'confirmed')
            AND r.expires_at > clock_timestamp()
      )
    ORDER BY s.created_at;
$$;

REVOKE ALL ON FUNCTION public.get_public_cafe_availability(UUID)
    FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_cafe_availability(UUID)
    TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.update_cafe_table_availability(
    p_cafe_id UUID,
    p_seat_ids UUID[],
    p_status TEXT
)
RETURNS TABLE (
    id UUID,
    occupancy_status TEXT,
    status_updated_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_seat_id UUID;
    v_requested_count INTEGER;
    v_found_count INTEGER;
    v_now TIMESTAMPTZ := clock_timestamp();
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication is required.'
            USING ERRCODE = '28000';
    END IF;
    IF p_status IS NULL
       OR p_status NOT IN ('unknown', 'available', 'occupied', 'unavailable') THEN
        RAISE EXCEPTION 'Unsupported table availability status.'
            USING ERRCODE = '22023';
    END IF;
    IF p_seat_ids IS NULL
       OR cardinality(p_seat_ids) NOT BETWEEN 1 AND 100
       OR array_position(p_seat_ids, NULL) IS NOT NULL THEN
        RAISE EXCEPTION 'Select between 1 and 100 tables.'
            USING ERRCODE = '22023';
    END IF;
    IF cardinality(p_seat_ids) <> (
        SELECT COUNT(DISTINCT selected.seat_id)
        FROM unnest(p_seat_ids) AS selected(seat_id)
    ) THEN
        RAISE EXCEPTION 'A table was selected more than once.'
            USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (
        SELECT 1
        FROM public.cafe_partners AS cp
        WHERE cp.user_id = v_user_id
          AND cp.cafe_id = p_cafe_id
          AND cp.status = 'approved'
    ) THEN
        RAISE EXCEPTION 'Approved partner access to this café is required.'
            USING ERRCODE = '42501';
    END IF;

    v_requested_count := cardinality(p_seat_ids);
    SELECT COUNT(*) INTO v_found_count
    FROM public.seats AS s
    WHERE s.cafe_id = p_cafe_id
      AND s.id = ANY(p_seat_ids);

    IF v_found_count <> v_requested_count THEN
        RAISE EXCEPTION 'One or more selected tables do not belong to this café.'
            USING ERRCODE = '42501';
    END IF;

    FOR v_seat_id IN
        SELECT selected.seat_id
        FROM unnest(p_seat_ids) AS selected(seat_id)
        ORDER BY selected.seat_id
    LOOP
        PERFORM public.expire_stale_reservations(v_seat_id);
    END LOOP;

    PERFORM 1
    FROM public.seats AS s
    WHERE s.cafe_id = p_cafe_id
      AND s.id = ANY(p_seat_ids)
    ORDER BY s.id
    FOR UPDATE;

    IF EXISTS (
        SELECT 1
        FROM public.reservations AS r
        WHERE r.seat_id = ANY(p_seat_ids)
          AND (
              r.status = 'checked_in'
              OR (
                  r.status IN ('pending', 'confirmed')
                  AND r.expires_at > clock_timestamp()
              )
          )
    ) THEN
        RAISE EXCEPTION 'One or more selected tables have an active reservation or checked-in customer.'
            USING ERRCODE = '55000';
    END IF;

    RETURN QUERY
    UPDATE public.seats AS s
    SET occupancy_status = p_status,
        status_updated_at = v_now
    WHERE s.cafe_id = p_cafe_id
      AND s.id = ANY(p_seat_ids)
    RETURNING s.id, s.occupancy_status, s.status_updated_at;
END;
$$;

REVOKE ALL ON FUNCTION public.create_cafe_tables(UUID, JSONB)
    FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.update_cafe_table_availability(UUID, UUID[], TEXT)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_cafe_tables(UUID, JSONB)
    TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_cafe_table_availability(UUID, UUID[], TEXT)
    TO authenticated;
