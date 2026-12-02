# GUIDE: backend/src/routes/

## 1. Mục đích
Định nghĩa endpoint, xác thực/ủy quyền ở biên và chuyển yêu cầu đã kiểm tra tới service. Không thực hiện truy vấn nghiệp vụ nặng trực tiếp.

## 2. Công nghệ và phiên bản
Fastify 5, TypeScript 5.7 trên Node.js 22 LTS.

## 3. Cấu trúc thư mục con
```text
routes/
├── GUIDE.md  # Quy ước HTTP
└── .gitkeep  # Giữ chỗ cho route đầu tiên
```

## 4. Quy ước đặt tên
File theo tài nguyên và kebab-case, ví dụ `test-jobs.ts`; handler dùng động từ rõ như `createTestJob`.

## 5. Quy ước viết code
Validate params/query/body tại route; trả JSON envelope thống nhất và mã HTTP phù hợp. Lỗi qua handler chung, log request ID.

## 6. Cách làm việc phổ biến
Thêm schema input/output → gắn route → gọi service → định nghĩa status/error → test request hợp lệ và sai cấu trúc.

## 7. Quan hệ với các phần khác
Được app server đăng ký; gọi `services/`, trao đổi kiểu `shared/`; không gọi AI hay sandbox trực tiếp.

## 8. Kiểm thử
Chưa có runner. Integration test route cần bao gồm validation fail, lỗi service và kết quả thành công.

## 9. Điều cấm kỵ
- Không tin dữ liệu request chưa validate.
- Không chạy job nặng đồng bộ.
- Không lộ stack trace hoặc nội dung bí mật trong response.

## 10. Kiểm tra trước khi hoàn thành
- [ ] Schema được gắn tại biên.
- [ ] Envelope, status và mã lỗi nhất quán.
- [ ] Service được gọi thay vì nhúng nghiệp vụ vào handler.
- [ ] Test cả nhánh lỗi.
