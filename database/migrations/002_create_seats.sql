
CREATE TABLE public.seats (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cafe_id UUID NOT NULL,
    seat_number VARCHAR(20) NOT NULL,
    seat_type VARCHAR(50) NOT NULL,
    capacity INTEGER NOT NULL CHECK (capacity > 0),
    created_at TIMESTAMPTZ DEFAULT NOW(),

    CONSTRAINT fk_seats_cafe
        FOREIGN KEY (cafe_id)
        REFERENCES public.cafes(id)
        ON DELETE CASCADE,

    CONSTRAINT unique_seat_per_cafe
        UNIQUE (cafe_id, seat_number)
);

ALTER TABLE public.seats
ENABLE ROW LEVEL SECURITY;
