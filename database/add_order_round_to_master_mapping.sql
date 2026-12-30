-- Seed Order Round ("LAN 1" -> "LAN 7") into public.master_mapping
INSERT INTO public.master_mapping (category, code, name, short_name, description, sort_order)
SELECT 'orderRound', 'LAN ' || gs, '', '', 'Order Round ' || gs, gs
FROM generate_series(1, 7) AS gs
WHERE NOT EXISTS (
  SELECT 1 FROM public.master_mapping m
  WHERE m.category = 'orderRound' AND UPPER(TRIM(m.code)) = 'LAN ' || gs
);
