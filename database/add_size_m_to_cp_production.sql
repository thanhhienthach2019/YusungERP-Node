-- ============================================================
-- Add Size M columns to Raw Material Production (CP) tables
-- ============================================================

-- 1. cp_production_plan
ALTER TABLE public.cp_production_plan
  ADD COLUMN IF NOT EXISTS plan_batch_m INTEGER DEFAULT 0;

-- 2. cp_production
ALTER TABLE public.cp_production
  ADD COLUMN IF NOT EXISTS batch_m_qty INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS weight_m_kg NUMERIC DEFAULT 0;

-- 3. raw_material_transactions
ALTER TABLE public.raw_material_transactions
  ADD COLUMN IF NOT EXISTS batch_m_qty INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS weight_m_kg NUMERIC DEFAULT 0;
