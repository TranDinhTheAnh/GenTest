# GUIDE: frontend/src/hooks/

## 1. Mục đích
Chia sẻ trạng thái và hành vi React giữa các màn. Không chứa component giao diện hay quy tắc server có thẩm quyền.

## 2. Công nghệ và phiên bản
React 19 hooks, TypeScript 5.7; Vite 6 và Node.js 22.

## 3. Cấu trúc thư mục con
```text
hooks/
├── GUIDE.md  # Quy ước hook
└── .gitkeep  # Giữ chỗ cho các hook sẽ thêm sau
```

## 4. Quy ước đặt tên
Tên file kebab-case, export bắt đầu `use` và camelCase, kiểu PascalCase; ví dụ `use-test-job.ts` export `useTestJob`.

## 5. Quy ước viết code
Hook dùng `lib/api` cho I/O, trả trạng thái có kiểu rõ ràng và không nuốt lỗi. Tránh lưu bản sao state có thể suy ra.

## 6. Cách làm việc phổ biến
Xác định state dùng chung → định nghĩa kết quả hook → dùng API client nếu cần → xử lý hủy/lifecycle → test các trạng thái.

## 7. Quan hệ với các phần khác
Được page/component gọi; gọi `lib/api` và dùng kiểu `shared/`. Không phụ thuộc trực tiếp backend runtime.

## 8. Kiểm thử
Chưa cấu hình runner. Kiểm tra kết quả ban đầu, cập nhật, lỗi và cleanup của hook có bất đồng bộ.

## 9. Điều cấm kỵ
- Không gọi hook có điều kiện.
- Không tự tạo kết nối mạng riêng.
- Không giấu lỗi bằng giá trị mặc định có vẻ thành công.

## 10. Kiểm tra trước khi hoàn thành
- [ ] Tuân thủ quy tắc React hooks.
- [ ] Kết quả và lỗi có kiểu rõ.
- [ ] Cleanup/hủy tác vụ được xử lý nếu cần.
- [ ] Test hành vi bất đồng bộ đã chạy.
