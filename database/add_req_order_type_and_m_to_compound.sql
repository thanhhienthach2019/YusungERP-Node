-- ============================================================
-- Add Order Type ('L/S' / 'M') and Size M Shortage/Net Req columns
-- to Compound Batch Order tables (cpd_order_request & cpd_requirement)
-- ============================================================

-- 1. Table cpd_order_request
ALTER TABLE public.cpd_order_request
  ADD COLUMN IF NOT EXISTS req_order_type VARCHAR(10) DEFAULT 'L/S';

UPDATE public.cpd_order_request
SET req_order_type = 'L/S'
WHERE req_order_type IS NULL OR TRIM(req_order_type) = '';

ALTER TABLE public.cpd_order_request
  ALTER COLUMN blend_ratio_l DROP NOT NULL,
  ALTER COLUMN blend_ratio_s DROP NOT NULL;

-- 2. Table cpd_requirement
ALTER TABLE public.cpd_requirement
  ADD COLUMN IF NOT EXISTS req_order_type VARCHAR(10) DEFAULT 'L/S',
  ADD COLUMN IF NOT EXISTS shortage_m NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS net_m_kg NUMERIC DEFAULT 0;

UPDATE public.cpd_requirement
SET req_order_type = 'L/S'
WHERE req_order_type IS NULL OR TRIM(req_order_type) = '';
