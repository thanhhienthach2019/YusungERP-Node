-- Add article and season columns to public.order_list
ALTER TABLE public.order_list
  ADD COLUMN IF NOT EXISTS article TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS season TEXT DEFAULT '';

-- Move existing remark values to article and clear remark
UPDATE public.order_list
SET
  article = COALESCE(remark, ''),
  remark = '';

-- Set season = 'FW27' for orders with order_date = '2026/12/24'
UPDATE public.order_list
SET season = 'FW27'
WHERE order_date IN ('2026/12/24', '2026-12-24');
