# GUIDE: testlib-templates/

## 1. Mục đích
Định vị generator mẫu và validator tương ứng cho dữ liệu test lập trình thi đấu. Không chứa API server hay giao diện.

## 2. Công nghệ và phiên bản
Ngôn ngữ generator sẽ theo nhu cầu bài toán và được ghi kèm template; toolchain cụ thể cần pin khi thêm generator. Giao diện gọi dự kiến qua backend worker.

## 3. Cấu trúc thư mục con
```text
testlib-templates/
├── GUIDE.md    # Hợp đồng cho generator mẫu
└── .gitkeep    # Giữ khu vực trước mẫu đầu tiên
```
Mỗi generator mới nên có thư mục theo tên bài toán/template và validator đi kèm.

## 4. Quy ước đặt tên
Tên thư mục/file kebab-case; tham số CLI thống nhất `--seed`, `--size`, `--type`. Ví dụ: `generator --seed 42 --size 100 --type random`.

## 5. Quy ước viết code
Cùng seed, kích thước, kiểu và phiên bản phải tái lập cùng output. Validate tham số, ghi lỗi ra stderr, không trộn log vào dữ liệu test. Mỗi generator bắt buộc có validator tương ứng.

## 6. Cách làm việc phổ biến
Tạo template → định nghĩa miền tham số → triển khai generator xác định → viết validator độc lập → thêm golden/reproducibility tests → ghi cách chạy.

## 7. Quan hệ với các phần khác
Backend job điều phối template; sandbox chạy chương trình khi cần; định dạng input/output và metadata trao đổi phải khớp contract `shared/`.

## 8. Kiểm thử
Chưa có runner. Tối thiểu chạy generator hai lần với cùng tham số để so sánh, xác nhận seed khác có thể đổi output, và kiểm tra validator chấp nhận/từ chối đúng.

## 9. Điều cấm kỵ
- Không tạo generator không có seed hoặc validator.
- Không dựa vào thời gian hiện tại/ngẫu nhiên toàn cục không seed.
- Không in thông tin chẩn đoán vào stdout khi stdout là dữ liệu.

## 10. Kiểm tra trước khi hoàn thành
- [ ] CLI có seed, size và type.
- [ ] Output tái lập với cùng seed và input.
- [ ] Validator tương ứng có test.
- [ ] Tham số sai được báo lỗi rõ.
- [ ] Contract dữ liệu tương thích `shared/`.
