# GUIDE: backend/src/services/

## 1. Mục đích
Điều phối các ca sử dụng giữa dữ liệu, AI, queue và sandbox adapter. Không xử lý giao thức HTTP hoặc chạy mã không tin cậy.

## 2. Công nghệ và phiên bản
TypeScript 5.7 và Node.js 22 LTS; Fastify 5 chỉ thuộc tầng giao vận.

## 3. Cấu trúc thư mục con
```text
services/
├── GUIDE.md  # Quy ước điều phối
└── .gitkeep  # Giữ chỗ cho service đầu tiên
```

## 4. Quy ước đặt tên
File kebab-case, hàm camelCase nêu hành động, kiểu PascalCase; ví dụ `submit-test-job.ts`, `submitTestJob`.

## 5. Quy ước viết code
Nhận input đã validate, gọi dependency qua interface, trả kết quả có kiểu. Lỗi được phân loại và truyền lên; log có ngữ cảnh tối thiểu.

## 6. Cách làm việc phổ biến
Mô tả use case → xác định dependency/interface → triển khai điều phối → queue hóa việc dài → test với dependency giả.

## 7. Quan hệ với các phần khác
Được route hoặc worker gọi; phụ thuộc model/adapter/queue và contract `shared/`. Không được phụ thuộc UI.

## 8. Kiểm thử
Chưa có runner. Unit test nhánh thành công, lỗi phụ thuộc và đảm bảo tác vụ dài được chuyển qua queue.

## 9. Điều cấm kỵ
- Không nhận input không qua validation.
- Không gọi shell/eval để chạy code người dùng.
- Không giấu lỗi bằng phản hồi thành công giả.

## 10. Kiểm tra trước khi hoàn thành
- [ ] Service không phụ thuộc framework HTTP nếu không cần.
- [ ] Dependency có thể thay thế trong test.
- [ ] Lỗi và side effect được kiểm soát.
- [ ] Test unit đã chạy.
