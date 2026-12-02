# GUIDE: backend/src/

## 1. Mục đích
Là mã nguồn server, phân tầng HTTP, ứng dụng, job và dữ liệu. Không chứa frontend.

## 2. Công nghệ và phiên bản
Node.js 22+, TypeScript 5.7, Fastify 5; dependency cụ thể nằm trong `package-lock.json`.

## 3. Cấu trúc thư mục con
```text
src/
├── GUIDE.md   # Quy ước phân tầng
├── routes/    # Giao thức HTTP và validation
├── services/  # Điều phối nghiệp vụ
├── jobs/      # Worker bất đồng bộ
├── models/    # Interface repository
└── db/        # PostgreSQL adapter và migration
```
Các thư mục giữ chỗ bằng `.gitkeep`.

## 4. Quy ước đặt tên
File kebab-case; class/kiểu PascalCase; function/biến camelCase; biến cấu hình SCREAMING_SNAKE_CASE.

## 5. Quy ước viết code
Route mỏng, phụ thuộc được tiêm rõ, lỗi đi qua handler chuẩn và log có request ID. Không nuốt ngoại lệ; không ghi payload nhạy cảm.

## 6. Cách làm việc phổ biến
Route nhận và validate → service điều phối → model/adapter thực hiện I/O → job xử lý tác vụ dài → test từng lớp và luồng tích hợp.

## 7. Quan hệ với các phần khác
Được entrypoint backend khởi tạo; xuất API cho frontend; sử dụng `shared/` cho contract. Chỉ adapter sandbox được phép yêu cầu thực thi mã cách ly.

## 8. Kiểm thử
Chạy `npm test` và `npm run build` từ `backend/`. Route được kiểm tra bằng Fastify inject và repository trong bộ nhớ.

## 9. Điều cấm kỵ
- Không đảo chiều phụ thuộc để service phụ thuộc vào route.
- Không chạy mã người dùng trong process này.
- Không truy cập request input trước validation.

## 10. Kiểm tra trước khi hoàn thành
- [ ] File nằm đúng tầng và không tạo vòng phụ thuộc.
- [ ] Lỗi có đường xử lý rõ.
- [ ] Contract cập nhật đồng bộ nếu payload đổi.
- [ ] Test tương ứng đã chạy.
