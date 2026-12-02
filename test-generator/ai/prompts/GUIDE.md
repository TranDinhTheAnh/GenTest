# GUIDE: ai/prompts/

## 1. Mục đích
Lưu nội dung prompt có phiên bản. Không chứa code gọi provider hoặc khóa xác thực.

## 2. Công nghệ và phiên bản
Markdown UTF-8; prompt không phụ thuộc runtime. Bộ gọi AI mục tiêu Python 3.12.

## 3. Cấu trúc thư mục con
```text
prompts/
├── GUIDE.md  # Quy tắc prompt
└── .gitkeep  # Giữ chỗ trước prompt đầu tiên
```

## 4. Quy ước đặt tên
Một prompt mỗi file; `ten-tac-vu.vN.md`, ví dụ `generate-cases.v1.md`. Placeholder dùng tên dễ hiểu như `{{problem_statement}}`.

## 5. Quy ước viết code
Ghi mục tiêu, input, định dạng JSON mong đợi và ràng buộc. Thay đổi nội dung có thể đổi hành vi thì tạo phiên bản mới; không ghi dữ liệu bí mật.

## 6. Cách làm việc phổ biến
Tạo file phiên bản mới → nêu placeholder → đồng bộ schema → thêm fixture/test → chọn phiên bản qua cấu hình rõ ràng.

## 7. Quan hệ với các phần khác
Loader trong `ai/` đọc file; schema tại `schemas/` kiểm tra kết quả. Backend chỉ nhận đầu ra đã validate.

## 8. Kiểm thử
Chưa có runner. Kiểm tra placeholder, fixture mẫu và contract JSON bằng test offline.

## 9. Điều cấm kỵ
- Không sửa prompt cũ để âm thầm đổi hành vi đã phát hành.
- Không nhúng khóa hoặc dữ liệu cá nhân thật.
- Không yêu cầu đầu ra tự do khi caller cần JSON có schema.

## 10. Kiểm tra trước khi hoàn thành
- [ ] Một file tương ứng một prompt/version.
- [ ] Placeholder được khai báo và có ý nghĩa.
- [ ] Schema/validator tương thích.
- [ ] Fixture đã được rà soát không chứa bí mật.
