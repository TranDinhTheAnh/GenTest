# GUIDE: sandbox/runner/

## 1. Mục đích
Điều phối một lần chạy cách ly từ chuẩn bị đến thu hồi tài nguyên. Không chứa chính sách tùy tiện từ người gọi.

## 2. Công nghệ và phiên bản
Docker Engine 27 trên Linux là mục tiêu; ngôn ngữ triển khai runner chưa chốt.

## 3. Cấu trúc thư mục con
```text
runner/
├── GUIDE.md  # Quy trình thực thi
└── .gitkeep  # Giữ chỗ đến khi runner được triển khai
```

## 4. Quy ước đặt tên
Tên file kebab-case, hàm theo hành động; thuật ngữ kết quả phân biệt `exitCode`, `timedOut`, `resourceLimited`.

## 5. Quy ước viết code
Thiết lập timeout/memory/network/user trước khi chạy. Cleanup bằng cơ chế đảm bảo luôn thực thi; lỗi khởi tạo không được giả thành kết quả chạy.

## 6. Cách làm việc phổ biến
Kiểm tra yêu cầu → tạo workspace tạm → khởi chạy theo policy → thu output giới hạn → kết thúc và xóa tài nguyên → trả kết quả đã chuẩn hóa.

## 7. Quan hệ với các phần khác
Được sandbox adapter gọi bởi worker; nhận policy từ `policies/`, không nhận lệnh trực tiếp từ frontend.

## 8. Kiểm thử
Chưa có runner test. Kiểm tra timeout, dọn dẹp trong lỗi/kill, output quá lớn và từ chối cấu hình thiếu giới hạn.

## 9. Điều cấm kỵ
- Không nối chuỗi input vào shell.
- Không bỏ cleanup ở bất kỳ nhánh lỗi nào.
- Không trả output không giới hạn hoặc thông tin host.

## 10. Kiểm tra trước khi hoàn thành
- [ ] Cấu hình an toàn áp dụng trước khi chạy.
- [ ] Timeout và resource limit có hiệu lực.
- [ ] Cleanup ở success, failure, timeout.
- [ ] Output được giới hạn và chuẩn hóa.
- [ ] Test cách ly đã chạy.
