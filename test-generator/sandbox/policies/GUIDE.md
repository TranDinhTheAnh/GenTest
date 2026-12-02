# GUIDE: sandbox/policies/

## 1. Mục đích
Lưu hồ sơ giới hạn được duyệt cho sandbox. Không chứa mã khởi chạy container hay chính sách do request tự định nghĩa.

## 2. Công nghệ và phiên bản
Định dạng policy sẽ là cấu hình có schema; Docker Engine 27 là runtime mục tiêu. Chưa chốt format trước khi có triển khai.

## 3. Cấu trúc thư mục con
```text
policies/
├── GUIDE.md  # Quy tắc giới hạn
└── .gitkeep  # Giữ chỗ trước policy đầu tiên
```

## 4. Quy ước đặt tên
Tên profile kebab-case theo ngôn ngữ/mục tiêu, ví dụ `python-default`; tên trường mô tả đơn vị tường minh.

## 5. Quy ước viết code
Mọi profile khai báo timeout, memory, network off, user không đặc quyền và cleanup. Mặc định giới hạn theo hướng fail-closed; thay đổi phải được review.

## 6. Cách làm việc phổ biến
Xác định nhu cầu → tạo profile giới hạn → validate bằng schema → test enforcement → rà soát rủi ro với người phụ trách bảo mật.

## 7. Quan hệ với các phần khác
Runner đọc profile đã duyệt; worker chỉ chọn profile có tên được cho phép, không ghi đè trường bảo mật.

## 8. Kiểm thử
Chưa có validator. Khi thêm policy, kiểm tra schema và xác nhận runtime thực thi từng giới hạn.

## 9. Điều cấm kỵ
- Không có profile cho phép network hoặc privilege tăng.
- Không dùng giá trị thiếu như “không giới hạn”.
- Không cho request client truyền raw runtime options.

## 10. Kiểm tra trước khi hoàn thành
- [ ] Các trường giới hạn bắt buộc có mặt.
- [ ] Policy qua schema validation.
- [ ] Runner thực thi đúng cấu hình.
- [ ] Review bảo mật và test enforcement hoàn tất.
