# GUIDE: frontend/src/pages/

## 1. Mục đích
Mỗi page biểu diễn một màn hình gắn với route. Không chứa thư viện UI tổng quát hay client mạng riêng.

## 2. Công nghệ và phiên bản
React 19, TypeScript 5.7, Vite 6, Tailwind CSS 4 trên Node.js 22 LTS.

## 3. Cấu trúc thư mục con
```text
pages/
├── GUIDE.md  # Quy ước màn hình
└── .gitkeep  # Giữ thư mục trước khi có route
```

## 4. Quy ước đặt tên
Tên component/file PascalCase theo màn hình, ví dụ `TestRunsPage.tsx`; hàm xử lý và trạng thái camelCase.

## 5. Quy ước viết code
Page điều phối hook và component; API chỉ qua `lib/api`. Mọi màn phải phân biệt đang tải, danh sách rỗng và lỗi; không giả định phản hồi thành công.

## 6. Cách làm việc phổ biến
Thêm route → tạo page → gọi hook/API client → dựng trạng thái tải/rỗng/lỗi/thành công → thêm test page và cập nhật điều hướng.

## 7. Quan hệ với các phần khác
Được router gọi; dùng `hooks/`, `components/`, `lib/` và kiểu trong `shared/`. Dữ liệu backend đi qua JSON envelope.

## 8. Kiểm thử
Chưa có runner. Mỗi màn mới cần test ít nhất trạng thái tải, rỗng/lỗi liên quan và luồng hiển thị chính.

## 9. Điều cấm kỵ
- Không truy cập DB, AI hoặc sandbox.
- Không gọi API trực tiếp từ page/component.
- Không hiển thị lỗi thô hoặc thông tin nội bộ cho người dùng.

## 10. Kiểm tra trước khi hoàn thành
- [ ] Route/page đã được nối đúng.
- [ ] Có loading, empty, error và success.
- [ ] Request qua lớp API.
- [ ] Test và type-check liên quan đã chạy.
