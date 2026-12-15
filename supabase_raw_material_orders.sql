-- Run this SQL in Supabase SQL Editor to create the dedicated table for Raw Material Order Slips
CREATE TABLE IF NOT EXISTS public.raw_material_orders (
  id BIGSERIAL PRIMARY KEY,
  slip_no TEXT UNIQUE NOT NULL,
  slip_date TEXT,
  slip_note TEXT,
  show_price BOOLEAN DEFAULT TRUE,
  demand_rows JSONB DEFAULT '[]'::jsonb,
  stock_map JSONB DEFAULT '{}'::jsonb,
  calc_rows JSONB DEFAULT '[]'::jsonb,
  order_items JSONB DEFAULT '[]'::jsonb,
  total_required_kg NUMERIC DEFAULT 0,
  total_stock_kg NUMERIC DEFAULT 0,
  total_order_kg NUMERIC DEFAULT 0,
  total_estimated_amount NUMERIC DEFAULT 0,
  created_by TEXT,
  updated_by TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_raw_material_orders_slip_no ON public.raw_material_orders (slip_no);
CREATE INDEX IF NOT EXISTS idx_raw_material_orders_slip_date ON public.raw_material_orders (slip_date);

-- Disable RLS & grant permissions for Supabase REST API (anon / authenticated / service_role)
ALTER TABLE public.raw_material_orders DISABLE ROW LEVEL SECURITY;
GRANT ALL ON TABLE public.raw_material_orders TO anon, authenticated, service_role;
GRANT USAGE, SELECT ON SEQUENCE public.raw_material_orders_id_seq TO anon, authenticated, service_role;
