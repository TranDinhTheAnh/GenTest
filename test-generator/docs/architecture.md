# Kiến trúc dự kiến

Đây là bản phác thảo ranh giới, không phải mô tả hệ thống đã triển khai.

```text
Browser → frontend → backend API → queue/worker
                              ├── ai (prompt + schema validation)
                              ├── testlib-templates (generator + validator)
                              └── sandbox (isolated execution)
frontend ↔ shared types ↔ backend
```

- **Frontend** chỉ giao tiếp qua lớp `lib/api`; không gọi AI, hàng đợi hoặc sandbox trực tiếp.
- **Backend** xác thực đầu vào tại biên. Tác vụ tốn thời gian được đưa vào hàng đợi; backend không thực thi mã do người dùng cung cấp.
- **AI** tạo đề xuất theo schema có phiên bản. Đầu ra chỉ được dùng sau khi xác thực.
- **Sandbox** là ranh giới bảo mật để chạy mã không tin cậy, cách ly khỏi API và dữ liệu bí mật.
- **testlib-templates** chứa các generator/validator có tính tái lập; dữ liệu trao đổi dùng định dạng có phiên bản do `shared/` quy định.

Các lựa chọn về lưu trữ, nhà cung cấp hàng đợi và giao thức job chưa được chốt. Ghi lựa chọn ảnh hưởng nhiều phần trong `decisions/`.
