# GUIDE: backend/src/jobs/

## 1. Mục đích
Chứa worker xử lý công việc bất đồng bộ, có thể thử lại an toàn. Không nhận HTTP trực tiếp.

## 2. Công nghệ và phiên bản
Node.js 22 LTS, TypeScript 5.7; Redis 7/BullMQ 5 là mục tiêu dự kiến, chốt khi triển khai queue.

## 3. Cấu trúc thư mục con
```text
jobs/
├── GUIDE.md  # Quy ước worker
└── .gitkeep  # Giữ chỗ cho worker đầu tiên
```

## 4. Quy ước đặt tên
Tên theo loại công việc kebab-case (`generate-tests.ts`); payload và kết quả dùng kiểu PascalCase.

## 5. Quy ước viết code
Job cần idempotent hoặc có khóa chống trùng, timeout và giới hạn retry rõ. Ghi trạng thái/lỗi có request/job ID; không log bí mật.

## 6. Cách làm việc phổ biến
Định nghĩa payload → enqueue từ service → viết worker → đặt retry/timeout → cập nhật trạng thái → test chạy lặp và thất bại.

## 7. Quan hệ với các phần khác
Service gửi job; worker dùng AI/generator/sandbox adapter theo hợp đồng và cập nhật trạng thái để backend cung cấp cho frontend.

## 8. Kiểm thử
Chưa có runner. Test xử lý thành công, retry, duplicate delivery và timeout bằng queue giả.

## 9. Điều cấm kỵ
- Không chạy công việc nặng bên trong request route.
- Không cho phép retry vô hạn hoặc retry lỗi vĩnh viễn.
- Không thực thi mã không tin cậy trong tiến trình worker.

## 10. Kiểm tra trước khi hoàn thành
- [ ] Payload có kiểu và phiên bản nếu cần.
- [ ] Retry, timeout, idempotency được xác định.
- [ ] Log không chứa bí mật.
- [ ] Test duplicate/failure đã chạy.
