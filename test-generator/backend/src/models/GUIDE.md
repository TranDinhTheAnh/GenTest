# GUIDE: backend/src/models/

## 1. Mục đích
Chứa mô hình dữ liệu nội bộ backend và mapping persistence. Không phải nguồn contract công khai cho frontend.

## 2. Công nghệ và phiên bản
TypeScript 5.7, Node.js 22+; PostgreSQL truy cập qua `pg`, không dùng ORM.

## 3. Cấu trúc thư mục con
```text
models/
├── GUIDE.md  # Quy ước mô hình
└── project-repository.ts # Interface persistence cho service
```

## 4. Quy ước đặt tên
Kiểu/model PascalCase; tên bảng và cột theo quy ước database sẽ được chốt khi có schema; mapping không dùng tên mơ hồ như `Data`.

## 5. Quy ước viết code
Tách model persistence khỏi API DTO. Xử lý lỗi DB có ngữ cảnh, không log chuỗi kết nối hay dữ liệu cá nhân.

## 6. Cách làm việc phổ biến
Xác định dữ liệu cần lưu → cập nhật schema/migration khi persistence được chọn → tạo mapping → chuyển đổi sang contract `shared/` → test mapping.

## 7. Quan hệ với các phần khác
Được service sử dụng; không để frontend import trực tiếp. Dữ liệu ra ngoài được chuyển thành DTO phù hợp.

## 8. Kiểm thử
Route/service test dùng repository giả; adapter PostgreSQL cần DB kiểm thử để xác minh migration và mapping.

## 9. Điều cấm kỵ
- Không đưa entity nội bộ thẳng vào response.
- Không sửa schema dữ liệu mà thiếu migration tương ứng.
- Không ghi credential hay dữ liệu nhạy cảm vào log.

## 10. Kiểm tra trước khi hoàn thành
- [ ] Entity và DTO được phân tách.
- [ ] Migration/schema đồng bộ nếu có.
- [ ] Lỗi persistence được xử lý rõ.
- [ ] Test mapping liên quan đã chạy.
