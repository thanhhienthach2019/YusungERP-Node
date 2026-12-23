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
  location TEXT DEFAULT '',
  model_code TEXT NOT NULL DEFAULT '',
  pantone_code TEXT DEFAULT '',
  separator TEXT DEFAULT '',
  shift TEXT DEFAULT '',
  workshop TEXT DEFAULT '',
  total_qty INTEGER DEFAULT 0,
  defect_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  note TEXT DEFAULT '',
  created_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.qc_scrap_records ADD COLUMN IF NOT EXISTS location TEXT DEFAULT '';
ALTER TABLE public.qc_scrap_records ADD COLUMN IF NOT EXISTS workshop TEXT DEFAULT '';
ALTER TABLE public.qc_scrap_records ADD COLUMN IF NOT EXISTS shift TEXT DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_qc_scrap_date ON public.qc_scrap_records (scrap_date);
CREATE INDEX IF NOT EXISTS idx_qc_scrap_location ON public.qc_scrap_records (location);
CREATE INDEX IF NOT EXISTS idx_qc_scrap_model ON public.qc_scrap_records (model_code);
CREATE INDEX IF NOT EXISTS idx_qc_scrap_pantone ON public.qc_scrap_records (pantone_code);

NOTIFY pgrst, 'reload schema';

-- 3. Seed 18 Standard Quality Defect Codes (safe idempotent insert)
INSERT INTO public.qc_defect_codes (defect_code, defect_name, defect_name_en, category, sort_order, is_active, note)
VALUES
  ('DF-001', 'Tạp chất', 'Impurity', 'General', 1, TRUE, '오염'),
  ('DF-002', 'Lỗ hơi, bong bóng', 'Bubbles', 'General', 2, TRUE, '기포'),
  ('DF-003', 'Liệu chết', 'Death material', 'IP', 3, TRUE, '원료찌꺼기'),
  ('DF-004', 'Thiếu liệu', 'Lacking material', 'IP', 4, TRUE, '양부족'),
  ('DF-005', 'Cấn khuôn, dính khuôn', 'Mold stick', 'IP', 5, TRUE, '몰드 자국 및 몰드 달라붙음'),
  ('DF-006', 'Múm biên, bể biên', 'Border / Tank', 'TM', 6, TRUE, '터짐'),
  ('DF-007', 'Lem màu, loan màu, khác màu', 'Color issue', 'General', 7, TRUE, '칼라오염/칼라이색'),
  ('DF-008', 'Cháy', 'Burnt', 'IP', 8, TRUE, '에어'),
  ('DF-009', 'Tét', 'Tearing', 'General', 9, TRUE, '찢어짐'),
  ('DF-010', 'Biến dạng, xước khuôn', 'Deform', 'IP', 10, TRUE, '변형'),
  ('DF-011', 'Cấn nước', 'Dented', 'IP', 11, TRUE, '이형제'),
  ('DF-012', 'Ngắn phế', 'Too short', 'General', 12, TRUE, '사이즈'),
  ('DF-013', 'Mài phạm - Phạm biên', 'Grinding over', 'TM', 13, TRUE, ''),
  ('DF-014', 'Ngắn - Dài', 'Short / Long', 'General', 14, TRUE, ''),
  ('DF-015', 'Phế test liệu', 'Test scrap', 'CP', 15, TRUE, ''),
  ('DF-016', 'Khuôn dơ - Lỗi khuôn', 'Dirty mold', 'IP', 16, TRUE, ''),
  ('DF-017', 'Thay khuôn - Đổi màu', 'Mold change', 'IP', 17, TRUE, ''),
  ('DF-018', 'Hẹp RB', 'Narrow RB', 'General', 18, TRUE, '')
ON CONFLICT (defect_code) DO NOTHING;
