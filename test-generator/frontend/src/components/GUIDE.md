# GUIDE: frontend/src/components/

## 1. Mục đích
Chứa UI có thể tái sử dụng giữa các page; không chứa định tuyến hay truy cập API.

## 2. Công nghệ và phiên bản
React 19, TypeScript 5.7, Tailwind CSS 4; dùng trong ứng dụng Vite 6 trên Node.js 22.

## 3. Cấu trúc thư mục con
```text
components/
├── GUIDE.md      # Quy chuẩn component dùng lại
└── .gitkeep      # Giữ chỗ trước khi component đầu tiên được thêm
```

## 4. Quy ước đặt tên
Component và file PascalCase (`GlassCard.tsx`); props có kiểu PascalCase (`GlassCardProps`); handler camelCase (`onDismiss`).

## 5. Quy ước viết code
`GlassCard` là mẫu thẻ kính dùng chung; nhận nội dung qua `children` và props có ý nghĩa. Dùng Tailwind theo token, đảm bảo focus/label; component trình bày không tự ghi log.

## 6. Cách làm việc phổ biến
Xác định UI có ít nhất hai nơi dùng → tạo component và props có kiểu → xử lý accessibility → thêm test render/tương tác → cập nhật nơi sử dụng.

## 7. Quan hệ với các phần khác
Được `pages/` và component khác sử dụng; nhận dữ liệu qua props, không gọi backend hoặc import service.

## 8. Kiểm thử
Chưa có lệnh chạy. Khi thêm component, kiểm tra render, tương tác bàn phím và trạng thái/props quan trọng bằng test UI.

## 9. Điều cấm kỵ
- Không thêm logic nghiệp vụ hay request mạng.
- Không sao chép một component dùng lại đã tồn tại.
- Không dùng `GlassCard` cho nội dung cần ngữ nghĩa khác nếu chưa xác nhận thiết kế.

## 10. Kiểm tra trước khi hoàn thành
- [ ] Props có kiểu và tối thiểu cần thiết.
- [ ] Có thể điều khiển bằng bàn phím khi tương tác.
- [ ] Không có request hoặc dữ liệu giả được trình bày như thật.
- [ ] Test component đã chạy.
