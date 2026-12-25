-- ERP System Settings Table
CREATE TABLE IF NOT EXISTS public.erp_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  category TEXT NOT NULL DEFAULT 'general',
  updated_by TEXT DEFAULT '',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Seed default settings
INSERT INTO public.erp_settings (key, category, value, updated_by)
VALUES
  ('company', 'company', '{
    "companyName": "YUSUNG ATECH VINA CO.,LTD",
    "taxCode": "3702493376",
    "address": "16B Vsip II-A, Road No. 26, Vietnam - Singapore Industrial Park II-A, Vinh Tan Ward, Ho Chi Minh City, Vietnam",
    "phone": "0975 448 616",
    "email": "it-hienthach@yusungms.com",
    "preparedBy": "Prepared By",
    "checkedBy": "Checked By",
    "approvedBy": "Approved By"
  }'::jsonb, 'system'),
  ('kpi', 'kpi', '{
    "dueSoonDays": 3,
    "scrapWarnPct": 2,
    "scrapCritPct": 5,
    "defaultDashPeriodMode": "current_plus_1"
  }'::jsonb, 'system'),
  ('production', 'production', '{
    "compoundLossRate": 15,
    "defaultBarcodeFormat": "2D",
    "defaultDivision": "IP Size",
    "defaultTagCount": 1
  }'::jsonb, 'system')
ON CONFLICT (key) DO NOTHING;
