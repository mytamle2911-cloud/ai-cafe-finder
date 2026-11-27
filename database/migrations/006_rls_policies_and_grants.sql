-- These migrations target a Supabase project where auth.users and the
-- anon/authenticated roles are provisioned by Supabase.

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cafe_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cafes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.seats ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can check own admin role"
    ON public.admin_users
    FOR SELECT
    TO authenticated
    USING (user_id = (SELECT auth.uid()));

CREATE POLICY "Admins can update applications"
    ON public.cafe_partners
    FOR UPDATE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.admin_users
            WHERE admin_users.user_id = auth.uid()
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.admin_users
            WHERE admin_users.user_id = auth.uid()
        )
    );

CREATE POLICY "Admins can view applications"
    ON public.cafe_partners
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.admin_users
            WHERE admin_users.user_id = auth.uid()
        )
    );

CREATE POLICY "Partners can submit applications"
    ON public.cafe_partners
    FOR INSERT
    TO authenticated
    WITH CHECK (
        user_id = auth.uid()
        AND status = 'pending'
        AND rejection_reason IS NULL
    );

CREATE POLICY "Partners can view own applications"
    ON public.cafe_partners
    FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());

CREATE POLICY "Allow public read access to cafes"
    ON public.cafes
    FOR SELECT
    TO anon
    USING (true);

CREATE POLICY "Admins can delete seats"
    ON public.seats
    FOR DELETE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.admin_users
            WHERE admin_users.user_id = (SELECT auth.uid())
        )
    );

CREATE POLICY "Admins can insert seats"
    ON public.seats
    FOR INSERT
    TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.admin_users
            WHERE admin_users.user_id = (SELECT auth.uid())
        )
    );

CREATE POLICY "Admins can update seats"
    ON public.seats
    FOR UPDATE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.admin_users
            WHERE admin_users.user_id = (SELECT auth.uid())
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.admin_users
            WHERE admin_users.user_id = (SELECT auth.uid())
        )
    );

CREATE POLICY "Approved partners can delete own seats"
    ON public.seats
    FOR DELETE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.cafe_partners AS cp
            WHERE cp.user_id = auth.uid()
              AND cp.cafe_id = seats.cafe_id
              AND cp.status = 'approved'
        )
    );

CREATE POLICY "Approved partners can insert own seats"
    ON public.seats
    FOR INSERT
    TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.cafe_partners AS cp
            WHERE cp.user_id = auth.uid()
              AND cp.cafe_id = seats.cafe_id
              AND cp.status = 'approved'
        )
    );

CREATE POLICY "Approved partners can update own seats"
    ON public.seats
    FOR UPDATE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.cafe_partners AS cp
            WHERE cp.user_id = auth.uid()
              AND cp.cafe_id = seats.cafe_id
              AND cp.status = 'approved'
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.cafe_partners AS cp
            WHERE cp.user_id = auth.uid()
              AND cp.cafe_id = seats.cafe_id
              AND cp.status = 'approved'
        )
    );

CREATE POLICY "Public can view seats"
    ON public.seats
    FOR SELECT
    TO anon, authenticated
    USING (true);

-- Explicit application-facing table privileges reported by the live audit.
GRANT SELECT ON TABLE public.admin_users TO authenticated;
GRANT INSERT, SELECT, UPDATE ON TABLE public.cafe_partners TO authenticated;
GRANT SELECT ON TABLE public.cafes TO anon;
GRANT SELECT ON TABLE public.seats TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.seats TO authenticated;

-- The catalog export also listed ancillary ACL privileges (such as
-- REFERENCES, TRIGGER, TRUNCATE, and MAINTAIN) for some roles. Their origin
-- and intent are not established by the export, so this migration does not
-- recreate them. Recheck effective ACLs in a disposable Supabase project.
