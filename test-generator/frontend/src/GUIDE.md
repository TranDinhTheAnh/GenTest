# GUIDE: frontend/src/

## 1. Mục đích
Chứa mã ứng dụng trình duyệt. Không chứa cấu hình triển khai hay mã backend.

## 2. Công nghệ và phiên bản
TypeScript 5.7, React 19; chạy trên Node.js 22 LTS với Vite 6.

## 3. Cấu trúc thư mục con
```text
src/
├── GUIDE.md     # Quy tắc mã nguồn
├── components/  # Component UI dùng lại
├── pages/       # Màn hình
├── hooks/       # Hook
└── lib/         # API client và tiện ích
```
Các thư mục con có `.gitkeep` cho đến khi có file mã.

## 4. Quy ước đặt tên
Tên file component PascalCase; file tiện ích và hook kebab-case hoặc theo quy ước export; biến/hàm camelCase, kiểu PascalCase. Ví dụ: `use-test-status.ts`, `TestStatus`.

## 5. Quy ước viết code
Ưu tiên component nhỏ có kiểu props rõ. Lỗi được chuyển tới UI xử lý, không nuốt lỗi. Log chỉ phục vụ chẩn đoán và không ghi token hay dữ liệu nhạy cảm.

## 6. Cách làm việc phổ biến
Tạo page trong `pages/` → tách phần dùng lại vào `components/` → trạng thái chung vào `hooks/` → I/O vào `lib/` → thêm test.

## 7. Quan hệ với các phần khác
Đây là điểm ghép các tầng frontend. API đi qua `lib/api`; hợp đồng JSON dùng kiểu tại `shared/`.

## 8. Kiểm thử
Chưa có runner. Mỗi thay đổi logic giao diện cần test phù hợp và chạy type-check/lint/build sau khi manifest được thêm.

## 9. Điều cấm kỵ
- Không đặt truy cập mạng trong JSX hoặc component.
- Không import mã backend.
- Không định nghĩa lại kiểu API đã có trong `shared/`.

## 10. Kiểm tra trước khi hoàn thành
- [ ] File nằm trong tầng đúng.
- [ ] Import không tạo phụ thuộc vòng.
- [ ] Trạng thái lỗi và tải được biểu diễn tại nơi phù hợp.
- [ ] Kiểm tra tự động liên quan đã chạy.
