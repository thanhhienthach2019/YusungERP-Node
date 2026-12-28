ALTER TABLE public.raw_material_orders
  ADD COLUMN IF NOT EXISTS slip_loss_rate NUMERIC(6,2) DEFAULT 0;
