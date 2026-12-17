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

## AI

Các tác vụ chat, chat tiếp sau lời giải, phân tích lỗi, phân tích đề và sinh test mẫu tiếp tục dùng DeepSeek. Cấu hình trong `backend/.env` hoặc `.env.local` ở thư mục gốc (không dùng biến `VITE_*`):

```env
DEEPSEEK_API_KEY=your-deepseek-api-key
DEEPSEEK_MODEL=deepseek-chat
DEEPSEEK_BASE_URL=https://api.vilao.ai/v1
```

Riêng lần gọi giải bài và lần thử chuẩn hóa lại JSON nếu cần, cấu hình model cùng endpoint/key riêng:

```env
SOLVER_AI_API_KEY=your-solver-ai-api-key
SOLVER_AI_MODEL=occ/claude-sonnet-5-5
SOLVER_AI_BASE_URL=https://your-solver-provider.example/v1
SOLVER_VIDEO_API_KEY=your-solver-video-api-key
SOLVER_VIDEO_MODEL=occ/claude-opus-5-5
SOLVER_AI_MAX_TOKENS=16000
SOLVER_AI_TIMEOUT_MS=0
```

`SOLVER_AI_BASE_URL` phải là endpoint tương thích với API chat completions mà provider cung cấp. `SOLVER_VIDEO_MODEL` chọn model riêng để tạo storyboard video; mặc định là `occ/claude-opus-5-5`. `SOLVER_VIDEO_API_KEY` là key riêng cho model tạo video; hai model dùng chung `SOLVER_AI_BASE_URL`. `SOLVER_AI_MAX_TOKENS` đặt giới hạn đầu ra của lời giải; giá trị mặc định là 16.000 và cần nằm trong giới hạn model/provider đang dùng. `SOLVER_AI_TIMEOUT_MS` là timeout upstream tính bằng mili giây; giá trị `0` (mặc định) tắt timeout ở backend. Việc này không thể vượt qua giới hạn thời gian do provider hoặc nền tảng deploy áp đặt. Thay URL mẫu bằng endpoint thực tế; nếu chưa cấu hình key hoặc endpoint, chức năng giải bài sẽ báo lỗi cấu hình rõ ràng. Chat hỏi tiếp lời giải vẫn dùng DeepSeek theo cấu hình cũ. Khởi động lại backend sau khi đổi cấu hình. Các key chỉ được backend dùng, không gửi xuống trình duyệt và không commit vào Git. Các route AI gồm `POST /api/v1/ai/solver/solve`, `/api/v1/ai/solver/video-scenes`, `/api/v1/ai/chat`, `/api/v1/ai/debugger/analyze`, `/api/v1/ai/problem/analyze` và `/api/v1/ai/tests/generate`.

Nội dung chat, đề bài, code và tệp đính kèm gửi ở các chức năng này sẽ được chuyển tới provider/model cấu hình trong backend. Solver nhận tối đa một tệp 8 MB: ảnh được gửi theo định dạng vision (model phải hỗ trợ ảnh), PDF có lớp văn bản và Word DOC/DOCX được trích xuất văn bản; PDF scan không có lớp văn bản chưa được OCR. Lời giải, code và test do AI tạo chưa được chạy bằng compiler/sandbox; cần rà soát trước khi sử dụng. Hệ thống cũng chưa sinh ZIP. Backend chưa có xác thực người dùng, nên chỉ chạy cục bộ hoặc đặt sau lớp xác thực trước khi triển khai công khai.

Prompt giải bài hướng dẫn model trình bày theo phong cách lời giải đề thi tuyển sinh: giải thích nhận xét và thuật toán, chứng minh tính đúng đắn, nêu độ phức tạp và viết code phù hợp ràng buộc. Nếu AI cần làm rõ, người dùng có thể trả lời ngay trên trang; các câu trả lời được gửi riêng cùng đề bài/tệp gốc để AI tiếp tục. Kết quả vẫn dùng nguyên các trường JSON hiện có để giữ nguyên bố cục giao diện.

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
