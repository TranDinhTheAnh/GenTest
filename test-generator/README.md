# Test Generator

Test Generator là khung dự án cho website hỗ trợ sinh bộ kiểm thử phục vụ lập trình thi đấu. Hệ thống dự kiến tách biệt giao diện, API, xử lý AI, sandbox chạy mã và thư viện mẫu sinh dữ liệu. Đây mới là cấu trúc và quy ước; chưa có ứng dụng chạy được hay logic nghiệp vụ.

## Cấu trúc

```text
test-generator/
├── docs/                 # Kiến trúc và quyết định thiết kế
├── frontend/             # Giao diện React
├── backend/              # API và xử lý nền
├── ai/                   # Prompt, schema và kiểm tra đầu ra AI
├── sandbox/              # Ranh giới thực thi mã cách ly
├── testlib-templates/    # Vị trí dành cho generator và validator mẫu
├── shared/               # Kiểu dữ liệu dùng chung frontend/backend
├── scripts/              # Tác vụ phát triển và bảo trì
└── infra/                # Cấu hình hạ tầng
```

## Yêu cầu và cách cài đặt/chạy

Hiện chưa có manifest phụ thuộc, mã nguồn ứng dụng hay lệnh chạy; vì vậy chưa thể cài đặt hoặc khởi động website. Đây là chủ ý của lần dựng khung này. Khi bổ sung ứng dụng, hãy đọc hướng dẫn của phần tương ứng và thêm manifest cùng lệnh chính thức trước khi ghi hướng dẫn chạy thực tế.

Phiên bản nền dự kiến được ghi trong các GUIDE: Node.js 22 LTS cho frontend/backend, Python 3.12 cho AI; công cụ cần dùng và phiên bản chính xác sẽ được chốt trong manifest của từng phần.

## Hướng dẫn theo phần

- [Quy tắc AI](./AGENTS.md)
- [Tài liệu và kiến trúc](./docs/GUIDE.md), [quyết định thiết kế](./docs/decisions/GUIDE.md)
- [Frontend](./frontend/GUIDE.md), [src](./frontend/src/GUIDE.md), [components](./frontend/src/components/GUIDE.md), [pages](./frontend/src/pages/GUIDE.md), [hooks](./frontend/src/hooks/GUIDE.md), [lib](./frontend/src/lib/GUIDE.md)
- [Backend](./backend/GUIDE.md), [src](./backend/src/GUIDE.md), [routes](./backend/src/routes/GUIDE.md), [services](./backend/src/services/GUIDE.md), [jobs](./backend/src/jobs/GUIDE.md), [models](./backend/src/models/GUIDE.md)
- [AI](./ai/GUIDE.md), [prompts](./ai/prompts/GUIDE.md), [schemas](./ai/schemas/GUIDE.md), [validators](./ai/validators/GUIDE.md)
- [Sandbox](./sandbox/GUIDE.md), [runner](./sandbox/runner/GUIDE.md), [policies](./sandbox/policies/GUIDE.md)
- [Mẫu testlib](./testlib-templates/GUIDE.md)
- [Kiểu dùng chung](./shared/GUIDE.md)
- [Scripts](./scripts/GUIDE.md)
- [Hạ tầng](./infra/GUIDE.md)

## Cấu hình

`.env.example` chỉ liệt kê tên biến dự kiến và không chứa bí mật. Tạo cấu hình cục bộ từ danh sách đó khi ứng dụng được triển khai; không commit tệp `.env` hoặc thông tin xác thực.
