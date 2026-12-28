-- Tạo bảng bom_m (Batch M) với cấu trúc giống hệt bảng bom_l / bom_s
CREATE TABLE IF NOT EXISTS public.bom_m (LIKE public.bom_l INCLUDING ALL);
