# GUIDE: ai/schemas/

## 1. Mục đích
Định nghĩa cấu trúc dữ liệu cho đầu vào/đầu ra AI. Không thực hiện gọi mô hình.

## 2. Công nghệ và phiên bản
Python 3.12, Pydantic 2; có thể xuất JSON Schema để trao đổi liên ngôn ngữ.

## 3. Cấu trúc thư mục con
```text
schemas/
├── GUIDE.md  # Quy ước schema
└── .gitkeep  # Giữ chỗ đến khi có schema đầu tiên
```

## 4. Quy ước đặt tên
Tên schema và model PascalCase, file theo use case kebab-case; ví dụ `generated-case.v1.py`.

## 5. Quy ước viết code
Trường bắt buộc, kiểu và giới hạn phải tường minh; từ chối trường ngoài hợp đồng nếu phù hợp. Schema có phiên bản khi thay đổi tương thích.

## 6. Cách làm việc phổ biến
Mô tả output cần thiết → định nghĩa model → kiểm tra serialization JSON → đồng bộ validator/prompt → thêm test hợp lệ và không hợp lệ.

## 7. Quan hệ với các phần khác
`validators/` dùng schema để kiểm tra phản hồi; contract đi qua backend và có thể phải đồng bộ trong `shared/`.

## 8. Kiểm thử
Chưa có test runner. Kiểm tra payload tốt, thiếu trường, sai kiểu và vượt giới hạn.

## 9. Điều cấm kỵ
- Không chấp nhận output chưa parse/validate.
- Không đổi schema không tương thích mà giữ nguyên version.
- Không đặt giá trị bí mật mặc định trong model.

## 10. Kiểm tra trước khi hoàn thành
- [ ] Kiểu, giới hạn và trường bắt buộc rõ.
- [ ] JSON serialization ổn định.
- [ ] Version cập nhật khi cần.
- [ ] Test pass/fail đã chạy.
