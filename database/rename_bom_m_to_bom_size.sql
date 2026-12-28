-- Đổi tên bảng bom_m thành bom_size (giữ nguyên toàn bộ dữ liệu và cột hiện có)
ALTER TABLE IF EXISTS public.bom_m RENAME TO bom_size;
