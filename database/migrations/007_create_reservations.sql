ALTER TABLE public.seats
    ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE public.reservations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    seat_id UUID NOT NULL
        REFERENCES public.seats(id)
        ON DELETE RESTRICT,
    customer_id UUID NOT NULL
        REFERENCES auth.users(id)
        ON DELETE CASCADE,
    customer_display_name TEXT NOT NULL,
    party_size INTEGER NOT NULL,
    estimated_arrival_at TIMESTAMPTZ NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    expires_at TIMESTAMPTZ NOT NULL,
    checked_in_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT reservations_party_size_check
        CHECK (party_size > 0),
    CONSTRAINT reservations_status_check
        CHECK (
            status IN (
                'pending',
                'confirmed',
                'checked_in',
                'completed',
                'cancelled',
                'rejected',
                'expired'
            )
        ),
    CONSTRAINT reservations_arrival_window_check
        CHECK (
            estimated_arrival_at >= created_at
            AND estimated_arrival_at <= created_at + INTERVAL '30 minutes'
        ),
    CONSTRAINT reservations_check_in_status_check
        CHECK (
            (status IN ('checked_in', 'completed') AND checked_in_at IS NOT NULL)
            OR (status NOT IN ('checked_in', 'completed') AND checked_in_at IS NULL)
        )
);

CREATE INDEX reservations_customer_created_at_idx
    ON public.reservations (customer_id, created_at DESC);

CREATE INDEX reservations_seat_created_at_idx
    ON public.reservations (seat_id, created_at DESC);

CREATE UNIQUE INDEX reservations_one_active_hold_per_seat_idx
    ON public.reservations (seat_id)
    WHERE status IN ('pending', 'confirmed');

ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Customers can view own reservations"
    ON public.reservations
    FOR SELECT
    TO authenticated
    USING (customer_id = (SELECT auth.uid()));

CREATE POLICY "Approved partners can view cafe reservations"
    ON public.reservations
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.seats AS s
            JOIN public.cafe_partners AS cp
              ON cp.cafe_id = s.cafe_id
            WHERE s.id = reservations.seat_id
              AND cp.user_id = (SELECT auth.uid())
              AND cp.status = 'approved'
        )
    );

REVOKE ALL ON TABLE public.reservations
    FROM PUBLIC, anon, authenticated;
GRANT SELECT (
    id,
    seat_id,
    customer_display_name,
    party_size,
    estimated_arrival_at,
    status,
    expires_at,
    checked_in_at,
    created_at,
    updated_at
) ON TABLE public.reservations TO authenticated;

CREATE FUNCTION public.expire_stale_reservations(p_seat_id UUID DEFAULT NULL)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
    v_seat_id UUID;
    v_expired_count INTEGER := 0;
    v_rows_updated INTEGER;
BEGIN
    FOR v_seat_id IN
        SELECT DISTINCT r.seat_id
        FROM public.reservations AS r
        WHERE r.status IN ('pending', 'confirmed')
          AND r.expires_at <= clock_timestamp()
          AND (p_seat_id IS NULL OR r.seat_id = p_seat_id)
        ORDER BY r.seat_id
    LOOP
        PERFORM 1
        FROM public.seats AS s
        WHERE s.id = v_seat_id
        FOR UPDATE;

        UPDATE public.reservations AS r
        SET status = 'expired',
            updated_at = clock_timestamp()
        WHERE r.seat_id = v_seat_id
          AND r.status IN ('pending', 'confirmed')
          AND r.expires_at <= clock_timestamp();

        GET DIAGNOSTICS v_rows_updated = ROW_COUNT;
        v_expired_count := v_expired_count + v_rows_updated;
    END LOOP;

    RETURN v_expired_count;
END;
$$;

REVOKE ALL ON FUNCTION public.expire_stale_reservations(UUID)
    FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.prevent_seat_changes_during_active_reservation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM public.reservations AS r
        WHERE r.seat_id = OLD.id
          AND r.status = 'checked_in'
    ) THEN
        IF TG_OP = 'DELETE' THEN
            RAISE EXCEPTION 'This table cannot be deleted while a reservation is checked in.'
                USING ERRCODE = '55000';
        END IF;

        IF NEW.occupancy_status <> 'occupied' THEN
            RAISE EXCEPTION 'A table with a checked-in reservation must remain occupied.'
                USING ERRCODE = '55000';
        END IF;
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.reservations AS r
        WHERE r.seat_id = OLD.id
          AND r.status IN ('pending', 'confirmed')
          AND r.expires_at > clock_timestamp()
    ) THEN
        RAISE EXCEPTION 'This table cannot be edited or deleted while it has an active reservation hold.'
            USING ERRCODE = '55000';
    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER prevent_seat_changes_during_active_reservation_trigger
    BEFORE UPDATE OR DELETE ON public.seats
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_seat_changes_during_active_reservation();

REVOKE ALL ON FUNCTION public.prevent_seat_changes_during_active_reservation()
    FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.request_reservation(
    p_seat_id UUID,
    p_party_size INTEGER,
    p_estimated_arrival_at TIMESTAMPTZ
)
RETURNS public.reservations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_now TIMESTAMPTZ := transaction_timestamp();
    v_seat public.seats%ROWTYPE;
    v_display_name TEXT;
    v_reservation public.reservations%ROWTYPE;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication is required.'
            USING ERRCODE = '28000';
    END IF;

    IF p_party_size IS NULL OR p_party_size <= 0 THEN
        RAISE EXCEPTION 'Party size must be a positive integer.'
            USING ERRCODE = '22023';
    END IF;

    IF p_estimated_arrival_at IS NULL
       OR p_estimated_arrival_at < v_now
       OR p_estimated_arrival_at > v_now + INTERVAL '30 minutes' THEN
        RAISE EXCEPTION 'Estimated arrival must be within 30 minutes of the request.'
            USING ERRCODE = '22023';
    END IF;

    SELECT NULLIF(BTRIM(u.raw_user_meta_data ->> 'username'), '')
    INTO v_display_name
    FROM auth.users AS u
    WHERE u.id = v_user_id;

    IF v_display_name IS NULL THEN
        SELECT NULLIF(BTRIM(u.raw_user_meta_data ->> 'full_name'), '')
        INTO v_display_name
        FROM auth.users AS u
        WHERE u.id = v_user_id;
    END IF;

    IF v_display_name IS NULL THEN
        RAISE EXCEPTION 'Add a display name to your account before requesting a reservation.'
            USING ERRCODE = '22023';
    END IF;

    SELECT s.*
    INTO v_seat
    FROM public.seats AS s
    WHERE s.id = p_seat_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Table not found.'
            USING ERRCODE = 'P0002';
    END IF;

    PERFORM public.expire_stale_reservations(p_seat_id);

    IF NOT v_seat.is_active THEN
        RAISE EXCEPTION 'This table is not accepting reservations.'
            USING ERRCODE = '55000';
    END IF;

    IF v_seat.occupancy_status <> 'available' THEN
        RAISE EXCEPTION 'This table is not physically available.'
            USING ERRCODE = '55000';
    END IF;

    IF p_party_size > v_seat.capacity THEN
        RAISE EXCEPTION 'Party size exceeds table capacity.'
            USING ERRCODE = '22023';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.reservations AS r
        WHERE r.seat_id = p_seat_id
          AND r.status = 'checked_in'
    ) THEN
        RAISE EXCEPTION 'This table has a checked-in reservation.'
            USING ERRCODE = '55000';
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.reservations AS r
        WHERE r.seat_id = p_seat_id
          AND r.status IN ('pending', 'confirmed')
          AND r.expires_at > clock_timestamp()
    ) THEN
        RAISE EXCEPTION 'This table already has an active reservation hold.'
            USING ERRCODE = '23505';
    END IF;

    INSERT INTO public.reservations (
        seat_id,
        customer_id,
        customer_display_name,
        party_size,
        estimated_arrival_at,
        status,
        expires_at
    )
    VALUES (
        p_seat_id,
        v_user_id,
        v_display_name,
        p_party_size,
        p_estimated_arrival_at,
        'pending',
        v_now + INTERVAL '15 minutes'
    )
    RETURNING * INTO v_reservation;

    RETURN v_reservation;
END;
$$;

CREATE FUNCTION public.list_my_reservations()
RETURNS SETOF public.reservations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
    v_user_id UUID := auth.uid();
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication is required.'
            USING ERRCODE = '28000';
    END IF;

    PERFORM public.expire_stale_reservations(NULL);

    RETURN QUERY
    SELECT r.*
    FROM public.reservations AS r
    WHERE r.customer_id = v_user_id
    ORDER BY r.created_at DESC;
END;
$$;

CREATE FUNCTION public.cancel_my_reservation(p_reservation_id UUID)
RETURNS public.reservations
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_seat_id UUID;
    v_reservation public.reservations%ROWTYPE;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication is required.'
            USING ERRCODE = '28000';
    END IF;

    SELECT r.seat_id
    INTO v_seat_id
    FROM public.reservations AS r
    WHERE r.id = p_reservation_id
      AND r.customer_id = v_user_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Reservation not found.'
            USING ERRCODE = 'P0002';
    END IF;

    PERFORM 1
    FROM public.seats AS s
    WHERE s.id = v_seat_id
    FOR UPDATE;

    PERFORM public.expire_stale_reservations(v_seat_id);

    SELECT r.*
    INTO v_reservation
    FROM public.reservations AS r
    WHERE r.id = p_reservation_id
      AND r.customer_id = v_user_id
    FOR UPDATE;

    IF v_reservation.status = 'expired' THEN
        RETURN v_reservation;
    END IF;

    IF v_reservation.status NOT IN ('pending', 'confirmed') THEN
        RAISE EXCEPTION 'Only a reservation before check-in can be cancelled.'
            USING ERRCODE = '55000';
    END IF;

    UPDATE public.reservations AS r
    SET status = 'cancelled',
        updated_at = clock_timestamp()
    WHERE r.id = p_reservation_id
    RETURNING r.* INTO v_reservation;

    RETURN v_reservation;
END;
$$;

CREATE FUNCTION public.list_cafe_reservations(p_cafe_id UUID)
RETURNS TABLE (
    reservation_id UUID,
    seat_id UUID,
    seat_number VARCHAR(20),
    customer_display_name TEXT,
    party_size INTEGER,
    estimated_arrival_at TIMESTAMPTZ,
    status TEXT,
    expires_at TIMESTAMPTZ,
    checked_in_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
    v_user_id UUID := auth.uid();
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication is required.'
            USING ERRCODE = '28000';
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

    PERFORM public.expire_stale_reservations(NULL);

    RETURN QUERY
    SELECT
        r.id,
        r.seat_id,
        s.seat_number,
        r.customer_display_name,
        r.party_size,
        r.estimated_arrival_at,
        r.status,
        r.expires_at,
        r.checked_in_at,
        r.created_at
    FROM public.reservations AS r
    JOIN public.seats AS s
      ON s.id = r.seat_id
    WHERE s.cafe_id = p_cafe_id
    ORDER BY r.created_at DESC;
END;
$$;

CREATE FUNCTION public.set_reservation_status(
    p_reservation_id UUID,
    p_next_status TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_seat_id UUID;
    v_seat public.seats%ROWTYPE;
    v_reservation public.reservations%ROWTYPE;
    v_now TIMESTAMPTZ := clock_timestamp();
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication is required.'
            USING ERRCODE = '28000';
    END IF;

    IF p_next_status NOT IN ('confirmed', 'rejected', 'checked_in') THEN
        RAISE EXCEPTION 'Use a supported partner reservation transition.'
            USING ERRCODE = '22023';
    END IF;

    SELECT r.seat_id
    INTO v_seat_id
    FROM public.reservations AS r
    WHERE r.id = p_reservation_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Reservation not found.'
            USING ERRCODE = 'P0002';
    END IF;

    SELECT s.*
    INTO v_seat
    FROM public.seats AS s
    WHERE s.id = v_seat_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Table not found.'
            USING ERRCODE = 'P0002';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.cafe_partners AS cp
        WHERE cp.user_id = v_user_id
          AND cp.cafe_id = v_seat.cafe_id
          AND cp.status = 'approved'
    ) THEN
        RAISE EXCEPTION 'Approved partner access to this café is required.'
            USING ERRCODE = '42501';
    END IF;

    PERFORM public.expire_stale_reservations(v_seat_id);

    SELECT r.*
    INTO v_reservation
    FROM public.reservations AS r
    WHERE r.id = p_reservation_id
    FOR UPDATE;

    IF v_reservation.status = 'expired' THEN
        RETURN v_reservation.status;
    END IF;

    IF p_next_status = 'confirmed'
       AND v_reservation.status = 'pending' THEN
        IF NOT v_seat.is_active OR v_seat.occupancy_status <> 'available' THEN
            RAISE EXCEPTION 'This table is not active and physically available.'
                USING ERRCODE = '55000';
        END IF;

        UPDATE public.reservations AS r
        SET status = 'confirmed',
            expires_at = v_now + INTERVAL '30 minutes',
            updated_at = v_now
        WHERE r.id = p_reservation_id
        RETURNING r.* INTO v_reservation;
    ELSIF p_next_status = 'rejected'
       AND v_reservation.status = 'pending' THEN
        UPDATE public.reservations AS r
        SET status = 'rejected',
            updated_at = v_now
        WHERE r.id = p_reservation_id
        RETURNING r.* INTO v_reservation;
    ELSIF p_next_status = 'checked_in'
       AND v_reservation.status = 'confirmed'
       AND v_reservation.expires_at > v_now THEN
        IF NOT v_seat.is_active OR v_seat.occupancy_status <> 'available' THEN
            RAISE EXCEPTION 'This table is not active and physically available.'
                USING ERRCODE = '55000';
        END IF;

        UPDATE public.reservations AS r
        SET status = 'checked_in',
            checked_in_at = v_now,
            updated_at = v_now
        WHERE r.id = p_reservation_id
        RETURNING r.* INTO v_reservation;

        UPDATE public.seats AS s
        SET occupancy_status = 'occupied',
            status_updated_at = v_now
        WHERE s.id = v_seat_id;
    ELSE
        RAISE EXCEPTION 'The requested reservation status transition is not allowed.'
            USING ERRCODE = '55000';
    END IF;

    RETURN v_reservation.status;
END;
$$;

CREATE FUNCTION public.complete_reservation(p_reservation_id UUID)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, auth
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_seat_id UUID;
    v_seat public.seats%ROWTYPE;
    v_reservation public.reservations%ROWTYPE;
    v_now TIMESTAMPTZ := clock_timestamp();
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication is required.'
            USING ERRCODE = '28000';
    END IF;

    SELECT r.seat_id
    INTO v_seat_id
    FROM public.reservations AS r
    WHERE r.id = p_reservation_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Reservation not found.'
            USING ERRCODE = 'P0002';
    END IF;

    SELECT s.*
    INTO v_seat
    FROM public.seats AS s
    WHERE s.id = v_seat_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Table not found.'
            USING ERRCODE = 'P0002';
    END IF;

    IF NOT EXISTS (
        SELECT 1
        FROM public.cafe_partners AS cp
        WHERE cp.user_id = v_user_id
          AND cp.cafe_id = v_seat.cafe_id
          AND cp.status = 'approved'
    ) THEN
        RAISE EXCEPTION 'Approved partner access to this café is required.'
            USING ERRCODE = '42501';
    END IF;

    SELECT r.*
    INTO v_reservation
    FROM public.reservations AS r
    WHERE r.id = p_reservation_id
    FOR UPDATE;

    IF v_reservation.status <> 'checked_in' THEN
        RAISE EXCEPTION 'Only a checked-in reservation can be completed.'
            USING ERRCODE = '55000';
    END IF;

    IF v_seat.occupancy_status <> 'occupied' THEN
        RAISE EXCEPTION 'The table is not marked occupied and cannot be released by completing this reservation.'
            USING ERRCODE = '55000';
    END IF;

    UPDATE public.reservations AS r
    SET status = 'completed',
        updated_at = v_now
    WHERE r.id = p_reservation_id
    RETURNING r.* INTO v_reservation;

    UPDATE public.seats AS s
    SET occupancy_status = 'available',
        status_updated_at = v_now
    WHERE s.id = v_seat_id;

    RETURN v_reservation.status;
END;
$$;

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
    is_active BOOLEAN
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
        s.is_active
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

REVOKE ALL ON FUNCTION public.request_reservation(UUID, INTEGER, TIMESTAMPTZ)
    FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.list_my_reservations()
    FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_my_reservation(UUID)
    FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.list_cafe_reservations(UUID)
    FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_reservation_status(UUID, TEXT)
    FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.complete_reservation(UUID)
    FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_public_cafe_availability(UUID)
    FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.request_reservation(UUID, INTEGER, TIMESTAMPTZ)
    TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_my_reservations()
    TO authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_my_reservation(UUID)
    TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_cafe_reservations(UUID)
    TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_reservation_status(UUID, TEXT)
    TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_reservation(UUID)
    TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_cafe_availability(UUID)
    TO anon, authenticated;
