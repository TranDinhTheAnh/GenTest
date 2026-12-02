# GUIDE: ai/

## 1. Mục đích
Quản lý prompt, schema và adapter cho tác vụ AI. Không quyết định quyền truy cập hoặc thực thi trực tiếp mã do AI trả về.

## 2. Công nghệ và phiên bản
Python 3.12, Pydantic 2; SDK nhà cung cấp chưa được chọn và phải được khóa phiên bản khi thêm manifest.

## 3. Cấu trúc thư mục con
```text
ai/
├── GUIDE.md       # Quy chuẩn AI
├── prompts/       # Prompt có phiên bản, mỗi prompt một file
├── schemas/       # Schema cho yêu cầu và phản hồi
└── validators/    # Parse và xác thực kết quả
```
Mỗi thư mục mã hiện giữ chỗ bằng `.gitkeep`.

## 4. Quy ước đặt tên
Prompt kebab-case kèm phiên bản (`generate-cases.v1.md`); schema/validator theo tên use case. Biến môi trường SCREAMING_SNAKE_CASE; không đặt giá trị khóa trong mã.

## 5. Quy ước viết code
Mỗi prompt là file riêng, bất biến theo phiên bản. Đầu ra LLM phải là JSON và được kiểm tra bằng schema trước khi dùng. JSON sai/schema sai thử lại tối đa 2 lần sau lần đầu (tổng tối đa 3 lần), sau đó trả lỗi rõ. Không ghi khóa API vào mã hoặc log.

## 6. Cách làm việc phổ biến
Thêm tác vụ: tạo prompt version mới → định nghĩa schema → triển khai validator → cấu hình giới hạn retry → thêm test fixture hợp lệ/sai → cập nhật caller.

## 7. Quan hệ với các phần khác
Được gọi qua adapter từ backend worker/service; nhận input đã kiểm tra và trả JSON đã validate theo contract `shared/`. AI không gọi sandbox.

## 8. Kiểm thử
Chưa có manifest. Test parse JSON, schema pass/fail, retry giới hạn và lỗi provider bằng fixture/mocked client; không cần gọi API trả phí trong unit test.

## 9. Điều cấm kỵ
- Không dùng đầu ra chưa validate.
- Không gộp nhiều prompt vào một file không phiên bản.
- Không ghi khóa API, dữ liệu cá nhân hoặc prompt chứa bí mật vào log.
- Không cho phép retry không giới hạn.

## 10. Kiểm tra trước khi hoàn thành
- [ ] Prompt có file và phiên bản riêng.
- [ ] Đầu ra JSON được xác thực trước khi trả caller.
- [ ] Retry dừng sau tối đa 3 lần tổng cộng.
- [ ] Bí mật được lấy từ môi trường/quản lý bí mật.
- [ ] Test trường hợp JSON hỏng và schema sai đã chạy.
