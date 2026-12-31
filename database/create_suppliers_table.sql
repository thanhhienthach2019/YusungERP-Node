-- =============================================================================
-- CREATE SUPPLIERS TABLE FOR PURCHASING MODULE
-- Run this script in Supabase SQL Editor (Project -> SQL Editor -> New query)
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.suppliers (
  id BIGSERIAL PRIMARY KEY,
  supplier_code TEXT NOT NULL UNIQUE,
  supplier_name TEXT NOT NULL,
  short_name TEXT DEFAULT '',
  category TEXT DEFAULT '',
  contact_person TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  email TEXT DEFAULT '',
  address TEXT DEFAULT '',
  tax_code TEXT DEFAULT '',
  payment_terms TEXT DEFAULT 'Net 30',
  currency TEXT DEFAULT 'VND',
  status TEXT NOT NULL DEFAULT 'ACTIVE',
  note TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  updated_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_suppliers_code ON public.suppliers (supplier_code);
CREATE INDEX IF NOT EXISTS idx_suppliers_name ON public.suppliers (supplier_name);
CREATE INDEX IF NOT EXISTS idx_suppliers_status ON public.suppliers (status);

-- Grant permissions matching ERP Supabase tables
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "suppliers_allow_all" ON public.suppliers;
CREATE POLICY "suppliers_allow_all"
  ON public.suppliers
  FOR ALL
  TO anon, authenticated, service_role
  USING (true)
  WITH CHECK (true);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.suppliers TO anon, authenticated, service_role;
GRANT USAGE, SELECT ON SEQUENCE public.suppliers_id_seq TO anon, authenticated, service_role;

-- Pre-seed existing suppliers from raw_material / raw_price
INSERT INTO public.suppliers (supplier_code, supplier_name, short_name, category, currency, status, created_by)
VALUES
  ('SUP-001', 'AkzoNobel', 'AkzoNobel', 'Curing Agent', 'USD', 'ACTIVE', 'system'),
  ('SUP-002', 'Cabot Corporation', 'Cabot', 'Pigment', 'USD', 'ACTIVE', 'system'),
  ('SUP-003', 'Chemours Dupont', 'Chemours', 'Pigment', 'USD', 'ACTIVE', 'system'),
  ('SUP-004', 'Dongjin Chemical', 'Dongjin', 'Foaming Agent', 'USD', 'ACTIVE', 'system'),
  ('SUP-005', 'Formosa Plastics', 'Formosa', 'Polymer/Resin', 'USD', 'ACTIVE', 'system'),
  ('SUP-006', 'Haiphat Chemical', 'Haiphat', 'Curing Agent', 'VND', 'ACTIVE', 'system'),
  ('SUP-007', 'Kumho Petrochemical', 'Kumho', 'Rubber', 'VND', 'ACTIVE', 'system'),
  ('SUP-008', 'Petrolimex', 'Petrolimex', 'Additive', 'VND', 'ACTIVE', 'system'),
  ('SUP-009', 'VRG Đồng Nai', 'VRG DN', 'Rubber', 'VND', 'ACTIVE', 'system'),
  ('SUP-010', 'Wilmar Oleo', 'Wilmar', 'Additive', 'VND', 'ACTIVE', 'system'),
  ('SUP-011', 'Yabashi White Stones', 'Yabashi', 'Filler', 'VND', 'ACTIVE', 'system')
ON CONFLICT (supplier_code) DO NOTHING;

-- Refresh PostgREST schema cache
NOTIFY pgrst, 'reload schema';
