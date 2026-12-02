# GUIDE: docs/decisions/

## 1. Mục đích
Lưu quyết định kiến trúc có hệ quả lâu dài. Không dùng ADR cho ghi chú tác vụ thường ngày.

## 2. Công nghệ và phiên bản
Markdown CommonMark; không có runtime hay phụ thuộc riêng.

## 3. Cấu trúc thư mục con
```text
decisions/
├── GUIDE.md   # Quy trình và mẫu ADR
└── .gitkeep   # Giữ thư mục khi chưa có ADR; được giải thích tại đây
```

## 4. Quy ước đặt tên
Dùng số thứ tự tăng dần và kebab-case: `0001-queue-provider.md`. Không đổi số của ADR đã tạo.

## 5. Quy ước viết
Mỗi quyết định phải có trạng thái, bối cảnh, lựa chọn, lý do và hệ quả. Viết trung lập, ghi cả mặt trái.

## 6. Cách làm việc phổ biến
Tạo file kế tiếp theo mẫu → nêu lựa chọn đã chọn và phương án thay thế → kiểm tra tác động tới GUIDE liên quan → liên kết ADR từ `architecture.md` nếu cần.

## 7. Quan hệ với các phần khác
ADR ràng buộc hoặc giải thích các phần; nó không thay thế cấu hình đang chạy hay API contract trong `shared/`.

## 8. Kiểm thử
Không có test tự động hiện tại. Kiểm tra tiêu đề và liên kết trước khi đánh dấu ADR là `Accepted`.

## 9. Điều cấm kỵ
- Không xóa hay viết lại lịch sử ADR đã chấp thuận.
- Không đưa bí mật, thông tin cá nhân hoặc nội dung prompt nhạy cảm vào quyết định.
- Không dùng ADR để lén thay đổi yêu cầu nghiệp vụ.

## 10. Kiểm tra trước khi hoàn thành
- [ ] Số và tên file chưa bị dùng.
- [ ] Bối cảnh, lựa chọn, lý do và hệ quả đều có.
- [ ] Trạng thái ADR rõ ràng.
- [ ] Các tài liệu chịu ảnh hưởng đã được liên kết/cập nhật.
