# GUIDE: frontend/

## 1. Mục đích
Chứa ứng dụng trình duyệt và thành phần giao diện. Không chứa API backend, bí mật hay quy tắc sinh test có thẩm quyền.

## 2. Công nghệ và phiên bản
React 19, Vite 6, TypeScript 5.7, Tailwind CSS 4; Node.js 22 LTS. Đây là phiên bản mục tiêu; manifest/lockfile sẽ là nguồn chốt phiên bản thực tế.

## 3. Cấu trúc thư mục con
```text
frontend/
├── GUIDE.md       # Quy chuẩn frontend
└── src/
    ├── GUIDE.md   # Quy ước mã nguồn
    ├── components/ # UI dùng lại, gồm GlassCard
    ├── pages/      # Màn hình theo route
    ├── hooks/      # Hook dùng lại
    └── lib/        # API client và tiện ích hạ tầng
```
Thư mục con có `.gitkeep` để giữ chỗ trước khi có mã.

## 4. Quy ước đặt tên
Component React PascalCase (`GlassCard.tsx`); hook `useX`; hàm/biến camelCase; kiểu/interface PascalCase; biến môi trường phía client dùng tiền tố `VITE_` và không chứa bí mật.

## 5. Quy ước viết code
Dùng TypeScript strict, formatter/linter thống nhất khi được cấu hình. `GlassCard` là vỏ thẻ kính dùng lại; giữ API props nhỏ và truy cập. Component không gọi API trực tiếp: dùng `lib/api`. Mọi màn hình có trạng thái tải, rỗng và lỗi; lỗi được hiển thị rõ, log không chứa dữ liệu nhạy cảm.

## 6. Cách làm việc phổ biến
Thêm màn hình: tạo page → lắp UI dùng lại → thêm hook nếu có trạng thái dùng chung → gọi endpoint qua `lib/api` → xử lý tải/rỗng/lỗi → thêm kiểm thử component/page.

## 7. Quan hệ với các phần khác
Gọi backend qua HTTP bằng hàm trong `src/lib`; kiểu payload lấy từ `shared/`. Không gọi `ai/`, queue hoặc sandbox trực tiếp. Backend trả envelope API thống nhất, dạng JSON.

## 8. Kiểm thử
Chưa có manifest hoặc lệnh test. Khi thêm mã, cấu hình test component; thay đổi phải có kiểm thử cho hành vi và kiểm tra type/lint/build qua script đã khai báo.

## 9. Điều cấm kỵ
- Không gọi `fetch`/client mạng trực tiếp từ component.
- Không đặt khóa API hay bí mật vào biến `VITE_*`.
- Không bỏ trạng thái tải/rỗng/lỗi ở bất kỳ màn nào.
- Không sao chép UI dùng lại thay vì dùng component chuẩn như `GlassCard`.

## 10. Kiểm tra trước khi hoàn thành
- [ ] Page dùng API client và kiểu từ `shared/`.
- [ ] Có trạng thái tải, rỗng và lỗi phù hợp.
- [ ] Component dùng lại tuân theo quy ước `GlassCard`.
- [ ] Test, type-check, lint và build đã chạy khi có script.
