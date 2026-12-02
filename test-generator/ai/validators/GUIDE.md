# GUIDE: ai/validators/

## 1. Mục đích
Parse và xác thực phản hồi mô hình trước khi caller sử dụng. Không phát sinh request AI.

## 2. Công nghệ và phiên bản
Python 3.12, Pydantic 2 và parser JSON chuẩn.

## 3. Cấu trúc thư mục con
```text
validators/
├── GUIDE.md  # Quy tắc xác thực
└── .gitkeep  # Giữ chỗ trước validator đầu tiên
```

## 4. Quy ước đặt tên
File `validate-<use-case>.py`; hàm `validate_<use_case>`; kiểu kết quả PascalCase.

## 5. Quy ước viết code
Phân biệt lỗi parse, lỗi schema và lỗi provider. Caller nhận lỗi cụ thể, không nhận object rỗng giả. Retry chỉ theo giới hạn chung: tối đa 2 lần thử lại.

## 6. Cách làm việc phổ biến
Chọn schema → parse JSON → validate → chuyển lỗi có cấu trúc → thêm test cho mỗi loại lỗi và số lần retry.

## 7. Quan hệ với các phần khác
Được adapter AI gọi; dùng `schemas/`, trả dữ liệu đã kiểm tra cho backend worker theo contract.

## 8. Kiểm thử
Chưa có runner. Dùng fixture offline cho JSON hỏng, schema sai, hợp lệ và retry cạn.

## 9. Điều cấm kỵ
- Không bỏ qua schema validation.
- Không thử lại vô hạn.
- Không trả nguyên văn output thô như kết quả hợp lệ.

## 10. Kiểm tra trước khi hoàn thành
- [ ] Parse và validate tách lỗi rõ.
- [ ] Retry tối đa theo cấu hình chung.
- [ ] Không rò rỉ output nhạy cảm vào log.
- [ ] Test fixture offline đã chạy.
