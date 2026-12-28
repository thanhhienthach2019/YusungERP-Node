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

-- 3. Update UI labels in public.languages (i18n)
INSERT INTO public.languages (key, vi, ko, zh, en)
VALUES
  ('btn_view_bom_m', 'Xem BOM Size IP', 'BOM Size IP 보기', '查看 BOM Size IP', 'View BOM Size IP'),
  ('tab_cpd_order', 'Order Request', 'Order Request', 'Order Request', 'Order Request'),
  ('tab_cpd_stock', 'Stock', 'Stock', 'Stock', 'Stock'),
  ('tab_cpd_requirement', 'Requirement', 'Requirement', 'Requirement', 'Requirement'),
  ('col_reg_date', 'Ngày Đăng Ký', '등록일', '登记日期', 'Register Date'),
  ('col_req_count', 'Lần Yêu Cầu', '요청 횟수', '需求次数', 'Request Count'),
  ('col_cp_etd', 'Liệu ETD', '자재 ETD', '材料ETD', 'Compound ETD'),
  ('col_odr_batch', 'Đợt Yêu Cầu', '요청 차수', '申请批次', 'Order Round'),
  ('col_action_del', 'Thao Tác', '작업', '操作', 'Action'),
  ('cpdr_title', 'Báo Cáo Đặt Trộn Liệu (Compound Order Report)', '원료 배합 발주 보고서 (Compound Order Report)', '混炼料订购报表 (Compound Order Report)', 'Compound Order Report'),
  ('cpdr_subtitle', 'Theo dõi tổng hợp & chi tiết nhu cầu NVL, tồn kho thực tế, thiếu hụt và tổng mẻ order', '원자재 소요량, 실사 재고, 부족량 및 총 주문 배치 종합/상세 현황', '跟踪汇总及详细的原物料需求、实际库存、缺料量及总订购配料', 'Comprehensive tracking of raw material demand, actual inventory, shortages, and batch orders')
ON CONFLICT (key) DO UPDATE SET
  vi = EXCLUDED.vi,
  ko = EXCLUDED.ko,
  zh = EXCLUDED.zh,
  en = EXCLUDED.en;
