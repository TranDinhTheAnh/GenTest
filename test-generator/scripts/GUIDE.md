# GUIDE: scripts/

## 1. Mục đích
Chứa lệnh hỗ trợ phát triển, kiểm tra hoặc bảo trì có thể gọi lại. Không chứa ứng dụng chạy thường trực hay hạ tầng triển khai.

## 2. Công nghệ và phiên bản
PowerShell 7 hoặc Node.js 22 cho script tương ứng; chọn một runtime cho mỗi script và ghi rõ yêu cầu.

## 3. Cấu trúc thư mục con
```text
scripts/
├── GUIDE.md  # Quy ước script
└── .gitkeep  # Giữ chỗ trước script đầu tiên
```

## 4. Quy ước đặt tên
Tên file theo hành động, kebab-case (`check-doc-links.ps1`); tham số có tên rõ và dùng đơn vị cụ thể.

## 5. Quy ước viết code
Kiểm tra input, mã thoát khác 0 khi thất bại, output ngắn gọn. Không in secret, không xóa dữ liệu ngoài phạm vi xác định.

## 6. Cách làm việc phổ biến
Xác định tác vụ lặp → chọn runtime sẵn có → thêm script và cách gọi → kiểm tra thành công/thất bại → cập nhật README hoặc tài liệu dùng script.

## 7. Quan hệ với các phần khác
Có thể gọi công cụ frontend/backend/docs; không chứa nghiệp vụ dùng trong runtime ứng dụng và không thay đổi policy sandbox.

## 8. Kiểm thử
Chưa có test script. Chạy bằng dữ liệu an toàn, xác nhận mã thoát, output và hành vi khi input không hợp lệ.

## 9. Điều cấm kỵ
- Không chứa credential hoặc mặc định phá hoại.
- Không dùng wildcard xóa trên đường dẫn chưa xác minh.
- Không nuốt lỗi và trả mã thành công.

## 10. Kiểm tra trước khi hoàn thành
- [ ] Runtime và cách gọi được ghi rõ.
- [ ] Input sai dừng với thông báo hữu ích.
- [ ] Không có secret hay thao tác phá hoại ngoài phạm vi.
- [ ] Đã thử cả nhánh thành công và thất bại.
