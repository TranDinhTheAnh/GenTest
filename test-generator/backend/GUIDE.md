# GUIDE: backend/

## 1. Mục đích
Chứa API, điều phối dịch vụ và xử lý nền phía server. Không chạy mã người dùng trực tiếp trong tiến trình backend.

## 2. Công nghệ và phiên bản
Node.js 22 LTS, TypeScript 5.7, Fastify 5; PostgreSQL 17 và Redis 7 là mục tiêu dự kiến, cần chốt qua manifest/quyết định.

## 3. Cấu trúc thư mục con
```text
backend/
├── GUIDE.md       # Quy chuẩn backend
└── src/
    ├── GUIDE.md   # Tổ chức mã nguồn
    ├── routes/    # HTTP endpoints
    ├── services/  # Quy tắc điều phối ứng dụng
    ├── jobs/      # Worker và tác vụ bất đồng bộ
    └── models/    # Mô hình dữ liệu server
```
Thư mục con có `.gitkeep` để giữ cấu trúc khi chưa có mã.

## 4. Quy ước đặt tên
File kebab-case; hàm/biến camelCase; kiểu PascalCase; biến môi trường SCREAMING_SNAKE_CASE. Ví dụ `API_PORT`, `createTestJob`.

## 5. Quy ước viết code
Phản hồi API thống nhất: thành công `{ "data": ... }`, lỗi `{ "error": { "code": "...", "message": "...", "requestId": "..." } }`. Kiểm tra dữ liệu tại biên trước khi xử lý. Log có cấu trúc, không ghi bí mật. Job nặng đưa vào hàng đợi, không giữ request mở.

## 6. Cách làm việc phổ biến
Thêm API: định nghĩa hợp đồng trong `shared/` → kiểm tra input ở route → chuyển nghiệp vụ sang service → đưa tác vụ nặng vào job → thêm test và cập nhật tài liệu.

## 7. Quan hệ với các phần khác
Nhận HTTP từ frontend, dùng kiểu `shared/`, gọi adapter AI hoặc hàng đợi theo hợp đồng; mã không tin cậy chỉ được gửi tới sandbox biệt lập. Không thực thi trực tiếp.

## 8. Kiểm thử
Chưa có manifest. Khi thêm mã, chạy unit test cho service, integration test cho route/validation và kiểm tra type/lint; không cần sandbox thật cho test route thông thường.

## 9. Điều cấm kỵ
- Không dùng `eval`, shell hoặc runtime để chạy code người dùng trong tiến trình backend.
- Không bỏ qua validation ở biên tin cậy.
- Không xử lý công việc nặng đồng bộ trong request.
- Không trả stack trace hay bí mật qua API.

## 10. Kiểm tra trước khi hoàn thành
- [ ] Hợp đồng API và envelope đúng quy ước.
- [ ] Input được validate trước khi gọi service.
- [ ] Công việc nặng được queue hóa.
- [ ] Không có đường thực thi mã không tin cậy trong tiến trình API.
- [ ] Test và kiểm tra kiểu đã chạy.
