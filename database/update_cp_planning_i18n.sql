-- Cập nhật từ điển i18n cho Production Planning (Size M / Size L / Size S)
INSERT INTO public.languages (key, vi, ko, zh, en)
VALUES
  ('cp_plan_title', 'Production Planning', 'Production Planning', 'Production Planning', 'Production Planning'),
  ('cp_plan_subtitle', 'Lập kế hoạch và điều độ sản xuất Compound theo ngày cho Size M, Size L & Size S', '일간 컴파운드 생산 계획 및 Size M, Size L, Size S 배치 스케줄링', '按日规划与调度 Compound 生产批次（Size M、Size L 与 Size S）', 'Plan and schedule daily Compound production batches across Size M, Size L & Size S'),
  ('cp_plan_created_title', 'Danh Sách Kế Hoạch Sản Xuất Đã Lập', '수립된 생산 계획 목록', '已制定生产计划列表', 'Scheduled Production Plans'),
  ('col_sheet_size_m', 'Size M', 'Size M', 'Size M', 'Size M'),
  ('col_sheet_size_l', 'Size L', 'Size L', 'Size L', 'Size L'),
  ('col_sheet_size_s', 'Size S', 'Size S', 'Size S', 'Size S'),
  ('lbl_batch_size_ls', 'Kích Cỡ Mẻ:', '배치 크기:', '批次规格:', 'Batch Size:'),
  ('msg_warn_single_batch_type', 'Trong 1 lần tạo tờ gạch sản xuất, chỉ được chọn duy nhất SIZE {size} (không được chọn lẫn lộn Size M, Size L và Size S)!', '작업 지시서 작성 시 단일 SIZE ({size})만 선택할 수 있습니다 (Size M, Size L, Size S 혼합 불가)!', '在创建生产工单时，只能选择单一规格 SIZE {size}（不可混选 Size M、Size L 和 Size S）！', 'When creating a job sheet, only one SIZE ({size}) can be selected (cannot mix Size M, Size L and Size S)!')
ON CONFLICT (key) DO UPDATE SET
  vi = EXCLUDED.vi,
  ko = EXCLUDED.ko,
  zh = EXCLUDED.zh,
  en = EXCLUDED.en;
