-- ============================================================================
-- PACKING PRODUCTION & FINISHED GOODS WAREHOUSE (TRANSACTIONS) SCHEMA
-- Run this script in Supabase SQL Editor
-- ============================================================================

-- 1. Packing Production Table (mirrors ip_production for Packing stage)
CREATE TABLE IF NOT EXISTS public.pk_production (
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

CREATE INDEX IF NOT EXISTS idx_pk_prod_planning ON public.pk_production (planning_code);
CREATE INDEX IF NOT EXISTS idx_pk_prod_model ON public.pk_production (model_code);
CREATE INDEX IF NOT EXISTS idx_pk_prod_date ON public.pk_production (product_date);

-- 2. Finished Goods Warehouse Transactions Table (IN = Packing Inbound, OUT = Outbound)
CREATE TABLE IF NOT EXISTS public.fg_transactions (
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

CREATE INDEX IF NOT EXISTS idx_fg_tx_type ON public.fg_transactions (tx_type);
CREATE INDEX IF NOT EXISTS idx_fg_tx_source_ref ON public.fg_transactions (source_ref);
CREATE INDEX IF NOT EXISTS idx_fg_tx_model ON public.fg_transactions (model_code);
CREATE INDEX IF NOT EXISTS idx_fg_tx_date ON public.fg_transactions (tx_date);

-- Disable RLS so API / service access works seamlessly
ALTER TABLE public.pk_production DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.fg_transactions DISABLE ROW LEVEL SECURITY;
