-- ============================================================================
-- QUALITY CONTROL (QC) - DEFECT CODES & SCRAP QUANTITY SCHEMA
-- Run this script in Supabase SQL Editor
-- ============================================================================

-- 1. Defect Codes Master Table
CREATE TABLE IF NOT EXISTS public.qc_defect_codes (
  id BIGSERIAL PRIMARY KEY,
  defect_code TEXT UNIQUE NOT NULL,
  defect_name TEXT NOT NULL,
  defect_name_en TEXT DEFAULT '',
  category TEXT DEFAULT 'General',
  sort_order INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT TRUE,
  note TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qc_defect_code ON public.qc_defect_codes (defect_code);
CREATE INDEX IF NOT EXISTS idx_qc_defect_sort ON public.qc_defect_codes (sort_order, id);
CREATE INDEX IF NOT EXISTS idx_qc_defect_active ON public.qc_defect_codes (is_active);

-- 2. Scrap / Reject Quantity Records Table
CREATE TABLE IF NOT EXISTS public.qc_scrap_records (
  id BIGSERIAL PRIMARY KEY,
  record_id TEXT UNIQUE NOT NULL,
  scrap_date TEXT NOT NULL DEFAULT '',
  model_code TEXT NOT NULL DEFAULT '',
  pantone_code TEXT DEFAULT '',
  separator TEXT DEFAULT '',
  total_qty INTEGER DEFAULT 0,
  defect_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  note TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qc_scrap_date ON public.qc_scrap_records (scrap_date);
CREATE INDEX IF NOT EXISTS idx_qc_scrap_model ON public.qc_scrap_records (model_code);
CREATE INDEX IF NOT EXISTS idx_qc_scrap_pantone ON public.qc_scrap_records (pantone_code);
