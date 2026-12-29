# Hướng dẫn đưa TITAN EDUCATION (Web-QLTG) lên mạng 24/7 (Miễn phí)

## Bước 1: Tạo Database PostgreSQL miễn phí trên Neon
1. Vào **https://neon.tech** → chọn **Continue with GitHub**.
2. Bấm **Create a project**:
   - Name: `titan-qltg-demo`
   - Region: **AWS Asia Pacific (Singapore)**
3. Copy chuỗi **Connection string (`DATABASE_URL`)** có dạng:
   `postgresql://neondb_owner:...@ep-xxx.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`

---

## Bước 2: Đẩy code lên GitHub của bạn
1. Vào **https://github.com/new** → tạo repository mới (khuyên chọn **Private**), đặt tên ví dụ `titan-qltg`, **không** tích thêm README.
2. Mở PowerShell tại thư mục `Web-QLTG` và chạy 2 lệnh sau (thay `<username>` bằng tên GitHub của bạn):
   ```powershell
   git remote add origin https://github.com/<username>/titan-qltg.git
   git push -u origin main
   ```

---

## Bước 3: Nạp dữ liệu mẫu ngẫu nhiên lên Neon (không dùng dữ liệu thật)
Mở PowerShell tại thư mục `Web-QLTG`, dán chuỗi `DATABASE_URL` từ Bước 1 và chạy:
```powershell
$env:Path = "C:\Program Files\nodejs;" + $env:Path
$env:DATABASE_URL = "DAN_CHUOI_NEON_DATABASE_URL_VAO_DAY"
npx.cmd prisma db push
npm.cmd run db:seed:demo
```
*(Lệnh này chỉ nạp dữ liệu mẫu ngẫu nhiên gồm 5 cơ sở, 20 lớp, 100 học sinh, điểm danh, điểm thi, xếp hạng lớp, lịch họp 2 tuần/lần và thông báo lên Neon — không ảnh hưởng dữ liệu thật trên máy bạn!)*

---

## Bước 4: Deploy lên Vercel để lấy link chia sẻ
1. Vào **https://vercel.com** → đăng nhập bằng **GitHub** → bấm **Add New → Project** → chọn repo `titan-qltg`.
2. Ở mục **Environment Variables**, thêm 2 biến:
   - `DATABASE_URL` = *(chuỗi từ Bước 1)*
   - `JWT_SECRET` = `titan-education-demo-secret-key-2026-random`
3. Bấm **Deploy** → sau ~1–2 phút bạn có ngay link `https://titan-qltg.vercel.app` để gửi mọi người xem tiến độ và góp ý!

### Tài khoản Demo trên bản chia sẻ:
- **Admin**: `admin@qltg.vn` / `Admin@123`
- **Phòng Giáo vụ**: `giaovu@qltg.vn` / `Giaovu@123`
- **Tổ Quản lý**: `quanly@qltg.vn` / `Quanly@123`
- **Trợ giảng**: `truong.ta@qltg.vn` / `Trogiang@123` *(có sẵn Popup Thông báo + Cảnh báo trễ hạn + Mã PIN họp hôm nay: `2468`)*
