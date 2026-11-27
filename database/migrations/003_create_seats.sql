CREATE TABLE public.seats (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cafe_id UUID NOT NULL,
    seat_number VARCHAR(20) NOT NULL,
    seat_type VARCHAR(50) NOT NULL,
    capacity INTEGER NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    table_shape TEXT,
    table_size TEXT,
    laptop_friendly BOOLEAN,
    has_power_outlet BOOLEAN,
    suitable_for TEXT[],
    occupancy_status TEXT NOT NULL DEFAULT 'unknown',
    status_updated_at TIMESTAMPTZ,

    CONSTRAINT fk_seats_cafe
        FOREIGN KEY (cafe_id)
        REFERENCES public.cafes(id)
        ON DELETE CASCADE,
    CONSTRAINT seats_capacity_check
        CHECK (capacity > 0),
    CONSTRAINT seats_occupancy_status_check
        CHECK (occupancy_status IN ('unknown', 'available', 'occupied', 'unavailable')),
    CONSTRAINT seats_table_shape_check
        CHECK (table_shape IS NULL OR table_shape IN ('round', 'square', 'rectangular')),
    CONSTRAINT seats_table_size_check
        CHECK (table_size IS NULL OR table_size IN ('small', 'medium', 'large')),
    CONSTRAINT unique_seat_per_cafe
        UNIQUE (cafe_id, seat_number)
);

ALTER TABLE public.seats ENABLE ROW LEVEL SECURITY;
