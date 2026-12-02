# GUIDE: infra/

## 1. Mục đích
Chứa cấu hình môi trường triển khai và tài nguyên hạ tầng. Không chứa logic ứng dụng hoặc bí mật triển khai.

## 2. Công nghệ và phiên bản
Docker Compose v2 cho môi trường phát triển là mục tiêu; Terraform 1.10 nếu sau này cần hạ tầng khai báo. Chưa có cấu hình triển khai.

## 3. Cấu trúc thư mục con
```text
infra/
├── GUIDE.md  # Quy chuẩn hạ tầng
└── .gitkeep  # Giữ chỗ trước khi chọn cấu hình cụ thể
```

## 4. Quy ước đặt tên
File cấu hình kebab-case; biến môi trường SCREAMING_SNAKE_CASE. Tên môi trường rõ như `development`, `staging`, `production`.

## 5. Quy ước viết code
Thay đổi có thể tái lập, review được và least-privilege. Secret lấy từ secret manager/biến môi trường; cấu hình mặc định không mở dịch vụ ra Internet.

## 6. Cách làm việc phổ biến
Nêu nhu cầu vận hành → cập nhật cấu hình và ví dụ không bí mật → kiểm tra định dạng/plan → rà quyền, network và chi phí → ghi thay đổi kiến trúc nếu cần.

## 7. Quan hệ với các phần khác
Triển khai frontend/backend/queue/database và cung cấp cấu hình cho chúng; sandbox cần được coi là workload đặc biệt, không dùng cấu hình container thông thường thay cho đánh giá cách ly.

## 8. Kiểm thử
Chưa có hạ tầng để chạy. Khi thêm cấu hình, chạy formatter/validator/plan ở chế độ an toàn trước khi áp dụng.

## 9. Điều cấm kỵ
- Không commit secret, state nhạy cảm hoặc credential.
- Không cấp quyền dư thừa hay mở network mặc định.
- Không tự áp dụng thay đổi hạ tầng production từ script không review.

## 10. Kiểm tra trước khi hoàn thành
- [ ] Cấu hình hợp lệ theo toolchain đã pin.
- [ ] Không có secret trong diff.
- [ ] Quyền, network và resource được rà soát.
- [ ] Plan/validator và review cần thiết đã hoàn tất.
