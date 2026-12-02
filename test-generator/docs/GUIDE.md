# GUIDE: docs/

## 1. Mục đích
Lưu tài liệu kiến trúc và quyết định có ảnh hưởng tới nhiều phần. Không chứa hướng dẫn cài đặt chi tiết của từng phần.

## 2. Công nghệ và phiên bản
Markdown CommonMark; không cần runtime. Dùng liên kết tương đối để tài liệu vẫn đúng khi chuyển máy.

## 3. Cấu trúc thư mục con
```text
docs/
├── GUIDE.md       # Quy ước khu vực tài liệu
├── architecture.md # Ranh giới và luồng dữ liệu dự kiến
└── decisions/     # Quyết định thiết kế dạng ADR
```
`decisions/` có `.gitkeep` vì hiện chưa có quyết định được chấp thuận.

## 4. Quy ước đặt tên
Tên tài liệu thường dùng kebab-case; quyết định dùng `NNNN-ten-ngan.md`, ví dụ `0001-async-jobs.md`. Dùng thuật ngữ nhất quán, viết tắt được giải nghĩa lần đầu.

## 5. Quy ước viết
Viết Markdown ngắn, nêu trạng thái và ngày khi thông tin có thể lỗi thời. Không ghi bí mật; đánh dấu đề xuất là đề xuất, không trình bày như hiện trạng.

## 6. Cách làm việc phổ biến
Khi có thay đổi kiến trúc: xác định độc giả → cập nhật `architecture.md` nếu luồng/ràng buộc đổi → tạo ADR nếu cần quyết định bền vững → rà liên kết.

## 7. Quan hệ với các phần khác
Tài liệu mô tả frontend, backend, AI, sandbox và hạ tầng; không được trở thành nguồn định nghĩa kiểu thay cho `shared/` hay cấu hình thực thi.

## 8. Kiểm thử
Không có lệnh test riêng ở giai đoạn khung. Khi sửa tài liệu, kiểm tra đường dẫn tương đối và xác nhận mô tả khớp cấu trúc hiện tại.

## 9. Điều cấm kỵ
- Không ghi thông tin xác thực, dữ liệu người dùng hoặc đầu ra chứa mã nhạy cảm.
- Không sửa lịch sử ADR đã chấp thuận để che giấu quyết định cũ; tạo quyết định thay thế.
- Không coi bản vẽ đề xuất là hệ thống đã triển khai.

## 10. Kiểm tra trước khi hoàn thành
- [ ] Liên kết và đường dẫn tồn tại.
- [ ] Phân biệt rõ hiện trạng với kế hoạch.
- [ ] Thêm hoặc cập nhật ADR khi có quyết định kiến trúc mới.
- [ ] Đã kiểm tra nội dung liên quan không bị mâu thuẫn.
