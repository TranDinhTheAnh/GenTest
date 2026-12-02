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

## Backend API

Backend hiện cung cấp CRUD dự án với Node.js 22+, TypeScript, Fastify và PostgreSQL.

1. Tạo project trên Neon, sau đó trong **Connect** chọn branch, database và role cần dùng.
2. Trong `backend/`, chạy `npm install`.
3. `neon init` / `neon deploy` tạo `.env.local` ở thư mục gốc. Backend tự đọc file này; nếu tự cấu hình thì sao chép `backend/.env.example` thành `backend/.env`. Đặt connection string có **Connection pooling** vào `DATABASE_URL` (hostname có `-pooler`); direct string vào `DATABASE_URL_UNPOOLED`.
4. Chạy `npm run db:migrate` để tạo bảng bằng kết nối direct.
5. Chạy `npm run dev`; health check tại `http://127.0.0.1:3000/health`.
6. Chạy `npm test` và `npm run build` để kiểm tra.

Ứng dụng dùng `DATABASE_URL` pooled; migration ưu tiên `DATABASE_URL_UNPOOLED` và từ chối host `-pooler`. Không commit `.env` hoặc gửi connection string/mật khẩu trong chat.

Endpoint dự án: `GET/POST /api/v1/projects`, `GET/PATCH/DELETE /api/v1/projects/:id`. Response thành công có dạng `{ "data": ... }`; lỗi có dạng `{ "error": { "code": "...", "message": "...", "requestId": "..." } }`.

API hiện chưa xác thực người dùng. Mặc định chỉ bind vào `127.0.0.1`; không triển khai công khai trước khi bổ sung xác thực/ủy quyền.

Phần frontend, AI, queue, sandbox, thư viện mẫu và hạ tầng vẫn là khung dự kiến. Phiên bản nền dự kiến cho các phần này: Python 3.12 cho AI và Node.js 22+ cho frontend/backend.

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
