-- Add period column to shipped_list for Shipping List & Executive Dashboard Period filtering
ALTER TABLE public.shipped_list
ADD COLUMN IF NOT EXISTS period TEXT DEFAULT '';

-- Optional backfill: populate period on existing shipped_list rows from matching order_list rows
UPDATE public.shipped_list s
SET period = COALESCE(
  (
    SELECT o.period
    FROM public.order_list o
    WHERE UPPER(TRIM(COALESCE(o.customer_po, ''))) = UPPER(TRIM(COALESCE(s.customer_po, '')))
      AND UPPER(TRIM(COALESCE(o.model_code, ''))) = UPPER(TRIM(COALESCE(s.model_code, '')))
      AND UPPER(TRIM(COALESCE(o.pantone_code, ''))) = UPPER(TRIM(COALESCE(s.pantone_code, '')))
      AND COALESCE(NULLIF(NULLIF(NULLIF(NULLIF(UPPER(TRIM(COALESCE(o.separator, ''))), '-'), '--'), 'NONE'), 'N/A'), '') =
          COALESCE(NULLIF(NULLIF(NULLIF(NULLIF(UPPER(TRIM(COALESCE(s.separator, ''))), '-'), '--'), 'NONE'), 'N/A'), '')
      AND COALESCE(o.period, '') <> ''
    ORDER BY o.id ASC
    LIMIT 1
  ),
  ''
)
WHERE COALESCE(s.period, '') = '';
