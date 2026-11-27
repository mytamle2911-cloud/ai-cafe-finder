
CREATE TABLE public.cafes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    address TEXT NOT NULL,
    area VARCHAR(100),
    description TEXT,
    price_range VARCHAR(50),
    phone VARCHAR(20),
    image_url TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
