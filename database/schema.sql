CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'APPAREL',
  price INTEGER NOT NULL CHECK (price >= 0), -- PHP centavos
  image_url TEXT,
  sizes TEXT[] NOT NULL DEFAULT '{}',
  colors TEXT[] NOT NULL DEFAULT '{}',
  description TEXT NOT NULL DEFAULT '',
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS orders (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  shipping_address TEXT NOT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cod','gcash_manual')),
  notes TEXT NOT NULL DEFAULT '',
  items JSONB NOT NULL,
  total_centavos INTEGER NOT NULL CHECK (total_centavos >= 0),
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO products (id,name,category,price,sizes,colors,description,stock)
VALUES
('tee-01','Barracks Core Tee','APPAREL',49900,ARRAY['S','M','L','XL','2XL'],ARRAY['Black','Olive','Sand'],'Everyday uniform. Heavyweight military-inspired streetwear.',25),
('tee-02','Unit Operations Tee','APPAREL',54900,ARRAY['S','M','L','XL','2XL'],ARRAY['Black','Olive'],'Built for the ones who show up.',20),
('cap-01','Barracks Field Cap','ACCESSORIES',39900,ARRAY['One size'],ARRAY['Black','Olive'],'Low-profile cap with an adjustable fit.',15),
('mug-01','Barracks Camp Mug','GEAR',29900,ARRAY['One size'],ARRAY['Black'],'Your daily fuel, on and off duty.',30)
ON CONFLICT (id) DO NOTHING;