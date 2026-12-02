# GUIDE: shared/

## 1. Mục đích
Nguồn duy nhất cho kiểu dữ liệu và hợp đồng trao đổi giữa frontend và backend. Không chứa UI, persistence hay logic server.

## 2. Công nghệ và phiên bản
TypeScript 5.7, JSON Schema khi cần kiểm tra runtime/liên ngôn ngữ; Node.js 22 cho tooling.

## 3. Cấu trúc thư mục con
```text
shared/
├── GUIDE.md  # Quy tắc contract
└── .gitkeep  # Giữ chỗ trước kiểu dùng chung đầu tiên
```

## 4. Quy ước đặt tên
Kiểu PascalCase (`TestJob`), trường camelCase, file kebab-case theo miền. Giá trị enum dùng chuỗi ổn định, dễ đọc.

## 5. Quy ước viết code
Giữ kiểu thuần, không phụ thuộc browser/server. Thay đổi contract cần tương thích ngược hoặc tăng phiên bản; runtime input vẫn phải được validate tại backend.

## 6. Cách làm việc phổ biến
Xác định nhu cầu hai phía → thêm/sửa kiểu và schema → cập nhật backend lẫn frontend trong cùng thay đổi → thêm kiểm tra tương thích.

## 7. Quan hệ với các phần khác
Frontend và backend cùng tiêu thụ; AI/sandbox/template ánh xạ vào contract khi trao đổi qua biên. `shared/` là nguồn chuẩn, không sao chép kiểu ở mỗi phía.

## 8. Kiểm thử
Chưa có script. Khi có mã, chạy type-check hai phía và test serialize/validate các payload quan trọng.

## 9. Điều cấm kỵ
- Không import framework hoặc runtime-specific code.
- Không tạo định nghĩa trùng lặp ở frontend/backend.
- Không thay đổi contract mà chỉ cập nhật một phía.

## 10. Kiểm tra trước khi hoàn thành
- [ ] Kiểu dùng chung chỉ định nghĩa tại đây.
- [ ] Frontend và backend đã cập nhật cùng lúc.
- [ ] Tương thích/version được cân nhắc.
- [ ] Type-check/test của cả hai phía đã chạy.
