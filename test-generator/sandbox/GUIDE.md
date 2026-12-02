# GUIDE: sandbox/

## 1. Mục đích
Ranh giới cách ly duy nhất cho việc chạy mã không tin cậy. Đây là phần nhạy cảm nhất về bảo mật của hệ thống; không dùng như tiện ích chạy lệnh chung.

## 2. Công nghệ và phiên bản
Linux container runtime Docker Engine 27 là mục tiêu nền; runtime/compiler ngôn ngữ sẽ được chốt riêng. Cần môi trường cách ly tăng cường phù hợp trước khi chạy trên dữ liệu thật.

## 3. Cấu trúc thư mục con
```text
sandbox/
├── GUIDE.md    # Chính sách an toàn
├── runner/     # Điều phối vòng đời thực thi
└── policies/   # Giới hạn và hồ sơ cấu hình
```
Thư mục con hiện dùng `.gitkeep`.

## 4. Quy ước đặt tên
File kebab-case; profile chính sách có tên theo ngôn ngữ và mục đích, ví dụ `cpp-default`; biến môi trường SCREAMING_SNAKE_CASE.

## 5. Quy ước viết code
Mỗi lần chạy bắt buộc giới hạn thời gian và bộ nhớ, tắt mạng, dùng tài khoản không đặc quyền, giới hạn tài nguyên khác phù hợp và dọn dẹp workspace/container sau chạy. Mặc định từ chối khi thiếu cấu hình an toàn; ghi log metadata tối thiểu.

## 6. Cách làm việc phổ biến
Thay đổi runner/policy: đánh giá đe dọa → xác định giới hạn → triển khai cách ly → test timeout/memory/network/cleanup → review bảo mật trước triển khai.

## 7. Quan hệ với các phần khác
Backend worker gửi yêu cầu qua adapter có kiểu; runner không nhận request trình duyệt trực tiếp và không được truy cập secret/backend network. Kết quả trả về theo contract đã định.

## 8. Kiểm thử
Chưa có runtime tích hợp. Test chính sách bằng mã kiểm thử vô hại trong môi trường cô lập: timeout, giới hạn bộ nhớ, không mạng, quyền người dùng và cleanup.

## 9. Điều cấm kỵ
- Không chạy mã người dùng trong backend API/worker host.
- Không bật mạng hoặc chạy với quyền root/đặc quyền.
- Không bỏ giới hạn thời gian, bộ nhớ hoặc dọn dẹp.
- Không coi container mặc định là biên an toàn tuyệt đối.

## 10. Kiểm tra trước khi hoàn thành
- [ ] Có timeout và memory limit bắt buộc.
- [ ] Network bị vô hiệu hóa.
- [ ] User không đặc quyền được dùng.
- [ ] Cleanup chạy cả khi thất bại/timeout.
- [ ] Kiểm tra bảo mật và test cô lập đã hoàn tất.
