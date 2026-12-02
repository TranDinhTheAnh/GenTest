# GUIDE: frontend/src/lib/

## 1. Mục đích
Chứa adapter hạ tầng phía trình duyệt, đặc biệt API client. Không chứa component hay endpoint handler.

## 2. Công nghệ và phiên bản
TypeScript 5.7, trình duyệt hiện đại, React 19/Vite 6; Node.js 22 cho tooling.

## 3. Cấu trúc thư mục con
```text
lib/
├── GUIDE.md  # Quy tắc adapter
└── .gitkeep  # Giữ chỗ cho api client
```

## 4. Quy ước đặt tên
File theo kebab-case, hàm export camelCase, kiểu PascalCase. API tập trung trong `api.ts` hoặc `api/` khi có nhiều module.

## 5. Quy ước viết code
`lib/api` chuẩn hóa base URL, JSON, lỗi HTTP và kiểu phản hồi. Trả lỗi rõ ràng cho caller; không log token, body nhạy cảm hay phản hồi nguyên văn.

## 6. Cách làm việc phổ biến
Thêm endpoint → thêm hàm API có kiểu từ `shared/` → chuẩn hóa lỗi/HTTP → gọi từ hook → kiểm thử request thành công và thất bại.

## 7. Quan hệ với các phần khác
Được hook gọi, giao tiếp với backend qua HTTP/JSON. Kiểu request/response lấy từ `shared/`; không phụ thuộc page.

## 8. Kiểm thử
Chưa có runner. Mock transport để kiểm tra URL, payload, parse JSON và lỗi mạng/HTTP.

## 9. Điều cấm kỵ
- Không đặt request trong component.
- Không nhúng endpoint bí mật hay API key vào bundle.
- Không biến lỗi HTTP thành dữ liệu thành công giả.

## 10. Kiểm tra trước khi hoàn thành
- [ ] Request có kiểu hợp đồng dùng chung.
- [ ] Lỗi HTTP, mạng và parse được biểu diễn rõ.
- [ ] Không log dữ liệu nhạy cảm.
- [ ] Test adapter đã chạy.
