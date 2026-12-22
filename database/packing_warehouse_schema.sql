-- ============================================================================
-- PACKING PRODUCTION & FINISHED GOODS WAREHOUSE (TRANSACTIONS) SCHEMA
-- Run this script in Supabase SQL Editor
-- ============================================================================

-- 1. Packing Production Table (mirrors ip_production for Packing stage)
CREATE TABLE IF NOT EXISTS public.packing_production (
  id BIGSERIAL PRIMARY KEY,
  no INTEGER,
  record_id TEXT UNIQUE NOT NULL,
  planning_code TEXT NOT NULL DEFAULT '',
  order_type TEXT DEFAULT 'Normal',
  division TEXT DEFAULT 'PK',
  stage TEXT DEFAULT 'PRD',
  customer_name TEXT DEFAULT '',
  model_code TEXT DEFAULT '',
  pantone_code TEXT DEFAULT '',
  separator TEXT DEFAULT '',
  fixed_etd TEXT DEFAULT '',
  product_date TEXT DEFAULT '',
  shift TEXT DEFAULT '',
  machine_name TEXT DEFAULT '',
  plan_id TEXT DEFAULT '',
  total NUMERIC DEFAULT 0,
  size_1 NUMERIC DEFAULT 0,
  size_1_5 NUMERIC DEFAULT 0,
  size_2 NUMERIC DEFAULT 0,
  size_2_5 NUMERIC DEFAULT 0,
  size_3 NUMERIC DEFAULT 0,
  size_3_5 NUMERIC DEFAULT 0,
  size_4 NUMERIC DEFAULT 0,
  size_4_5 NUMERIC DEFAULT 0,
  size_5 NUMERIC DEFAULT 0,
  size_5_5 NUMERIC DEFAULT 0,
  size_6 NUMERIC DEFAULT 0,
  size_6_5 NUMERIC DEFAULT 0,
  size_7 NUMERIC DEFAULT 0,
  size_7_5 NUMERIC DEFAULT 0,
  size_8 NUMERIC DEFAULT 0,
  size_8_5 NUMERIC DEFAULT 0,
  size_9 NUMERIC DEFAULT 0,
  size_9_5 NUMERIC DEFAULT 0,
  size_10 NUMERIC DEFAULT 0,
  size_10_5 NUMERIC DEFAULT 0,
  size_11 NUMERIC DEFAULT 0,
  size_11_5 NUMERIC DEFAULT 0,
  size_12 NUMERIC DEFAULT 0,
  size_12_5 NUMERIC DEFAULT 0,
  size_13 NUMERIC DEFAULT 0,
  size_13_5 NUMERIC DEFAULT 0,
  size_14 NUMERIC DEFAULT 0,
  size_14_5 NUMERIC DEFAULT 0,
  size_15 NUMERIC DEFAULT 0,
  note TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_packing_prod_planning ON public.packing_production (planning_code);
CREATE INDEX IF NOT EXISTS idx_packing_prod_model ON public.packing_production (model_code);
CREATE INDEX IF NOT EXISTS idx_packing_prod_date ON public.packing_production (product_date);

-- 2. Finished Goods Warehouse Transactions Table (IN = Packing Inbound, OUT = Outbound)
CREATE TABLE IF NOT EXISTS public.transactions (
  id BIGSERIAL PRIMARY KEY,
  tx_id TEXT UNIQUE NOT NULL,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('IN', 'OUT')),
  source_ref TEXT DEFAULT '',
  planning_code TEXT DEFAULT '',
  order_type TEXT DEFAULT 'Normal',
  customer_name TEXT DEFAULT '',
  model_code TEXT DEFAULT '',
  pantone_code TEXT DEFAULT '',
  separator TEXT DEFAULT '',
  fixed_etd TEXT DEFAULT '',
  tx_date TEXT DEFAULT '',
  shift TEXT DEFAULT '',
  warehouse TEXT DEFAULT 'FG-WH',
  destination TEXT DEFAULT '',
  total NUMERIC DEFAULT 0,
  size_1 NUMERIC DEFAULT 0,
  size_1_5 NUMERIC DEFAULT 0,
  size_2 NUMERIC DEFAULT 0,
  size_2_5 NUMERIC DEFAULT 0,
  size_3 NUMERIC DEFAULT 0,
  size_3_5 NUMERIC DEFAULT 0,
  size_4 NUMERIC DEFAULT 0,
  size_4_5 NUMERIC DEFAULT 0,
  size_5 NUMERIC DEFAULT 0,
  size_5_5 NUMERIC DEFAULT 0,
  size_6 NUMERIC DEFAULT 0,
  size_6_5 NUMERIC DEFAULT 0,
  size_7 NUMERIC DEFAULT 0,
  size_7_5 NUMERIC DEFAULT 0,
  size_8 NUMERIC DEFAULT 0,
  size_8_5 NUMERIC DEFAULT 0,
  size_9 NUMERIC DEFAULT 0,
  size_9_5 NUMERIC DEFAULT 0,
  size_10 NUMERIC DEFAULT 0,
  size_10_5 NUMERIC DEFAULT 0,
  size_11 NUMERIC DEFAULT 0,
  size_11_5 NUMERIC DEFAULT 0,
  size_12 NUMERIC DEFAULT 0,
  size_12_5 NUMERIC DEFAULT 0,
  size_13 NUMERIC DEFAULT 0,
  size_13_5 NUMERIC DEFAULT 0,
  size_14 NUMERIC DEFAULT 0,
  size_14_5 NUMERIC DEFAULT 0,
  size_15 NUMERIC DEFAULT 0,
  note TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transactions_type ON public.transactions (tx_type);
CREATE INDEX IF NOT EXISTS idx_transactions_source_ref ON public.transactions (source_ref);
CREATE INDEX IF NOT EXISTS idx_transactions_model ON public.transactions (model_code);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON public.transactions (tx_date);

-- Disable RLS so API / service access works seamlessly
ALTER TABLE public.packing_production DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions DISABLE ROW LEVEL SECURITY;
