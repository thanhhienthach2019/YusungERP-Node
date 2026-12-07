# YUSUNG TECH ERP (Node.js + Docker + Supabase)

Phiên bản chuyển đổi từ Google Apps Script sang **Node.js + Express + Docker + Supabase**, giữ nguyên toàn bộ giao diện HTML/CSS/JS và logic nghiệp vụ.

## Phạm vi Module hiện có (Phase 1)
- **Auth & Session**: Đăng nhập, kiểm tra phiên, phân quyền menu (`Auth.js`, `Session.js`, `UserManagementService.js`, `dashboard.html`).
- **Master Data**: Quản lý danh mục thuộc tính (`mappingsettings.html`, `MappingService.js`).
- **Sales & Orders**:
  - Order List (`orderlist.html`, `OrderList.js`)
  - Shipping List (`shippinglist.html`, `ShippingList.js`)
  - Order Balance (`orderbalance.html`, `OrderReport.js`)
  - Order Report (`salesorderreport.html`, `OrderReport.js`)
  - Shipping Report (`shippingreport.html`, `OrderReport.js`)

## 1. Chạy Local (Node.js >= 20)
```bash
cp .env.example .env
# Cập nhật SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY trong .env
npm install
npm start
```
Mở trình duyệt: `http://localhost:3000` (Healthcheck: `http://localhost:3000/health`).

## 2. Chạy bằng Docker
```bash
cp .env.example .env
docker compose up -d --build
```

## 3. Đưa lên GitHub
```bash
git init
git add .
git commit -m "Initial Yusung ERP Node.js + Docker (Master Data & Sales & Orders)"
git branch -M main
git remote add origin https://github.com/<tai-khoan-cua-ban>/<ten-repo>.git
git push -u origin main
```

## 4. Triển khai lên Dashcloud
1. Trên **Dashcloud**, tạo ứng dụng mới kết nối với GitHub repository vừa push (chọn deploy từ **Dockerfile**).
2. Cấu hình **Port**: `3000` (hoặc để Dashcloud tự truyền biến `PORT`, server tự động nhận `process.env.PORT`).
3. Cấu hình **Healthcheck Path**: `/health`.
4. Thêm **Environment Variables**:
   - `PORT=3000`
   - `NODE_ENV=production`
   - `TZ=Asia/Ho_Chi_Minh`
   - `SUPABASE_URL=https://whodhhsaojzfftzwdyrt.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY=<API Key Supabase của bạn>`
   - `SUPABASE_ENABLED=true`
5. Bấm **Deploy** và truy cập domain Dashcloud cấp.
