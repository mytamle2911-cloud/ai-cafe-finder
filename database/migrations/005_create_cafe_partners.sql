CREATE TABLE public.cafe_partners (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL
        REFERENCES auth.users(id)
        ON DELETE CASCADE,
    cafe_id UUID
        REFERENCES public.cafes(id)
        ON DELETE RESTRICT,
    full_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    cafe_name TEXT NOT NULL,
    cafe_address TEXT NOT NULL,
    position TEXT NOT NULL,
    application_type TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    rejection_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT cafe_partners_application_type_check
        CHECK (application_type IN ('existing_cafe', 'new_cafe')),
    CONSTRAINT cafe_partners_check
        CHECK (application_type <> 'existing_cafe' OR cafe_id IS NOT NULL),
    CONSTRAINT cafe_partners_check1
        CHECK (status <> 'approved' OR cafe_id IS NOT NULL),
    CONSTRAINT cafe_partners_status_check
        CHECK (status IN ('pending', 'approved', 'rejected'))
);
