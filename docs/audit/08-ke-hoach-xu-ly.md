# Audit Report: Kế hoạch Xu lý (Action Plan)

## Priority P0 (Lỗi chặn / Bảo mật - làm ngay)

| # | Việc cần làm | File liên quan | Công sức (S/M/L) |
|---|-------------|--------------|-----------------|
| P0-1 | Chạy `prisma generate` và `prisma migrate status` | prisma/ | S |
| P0-2 | Kiểm tra `prisma migrate diff` so với database hiện tại | prisma/ | S |
| P0-3 | Đảm bảo .env KHÑng commit lên git, thêm .gitignore | .env, .gitignore | S |
| P0-4 | Cập nhật ENCRYPTION_KEY trong .env production (không dùng fallback) | packages/shared/crypto.ts, .env | S |
| P0-5 | Thêm rate-limit middleware cho API routes quan trọng | apps/api/src/ (middleware) | M |
| P0-6 | Verify mỗi controller có apply guard hợp lý | apps/api/src/modules/*/controller.ts | M |
| P0-7 | Kiểm tra .env track git status (`git ls-files .env`) | Root | S |

## Priority P1 (Cấp cao - làm trong tuần)

| # | Việc cần làm | File liên quan | Công sức |
|---|-------------|--------------|----------|
| P1-1 | Kiểm tra ConverterModule có thực sự không có code không | apps/api/src/modules/converter/ | S |
| P1-2 | Kiểm tra AutomationModule có đủ service/controller không | apps/api/src/modules/automation/ | S |
| P1-3 | Verify Campaigns page match sidebar link | apps/web/app/campaigns/page.tsx | S |
| P1-4 | Verify API Management & System Monitoring page | apps/web/app/api-management/ | S |
| P1-5 | Chạy `npx knip` để tìm file/code không import | Toàn bộ monorepo | M |
| P1-8 | Kiểm tra mỗi module API có test (Jest) không | apps/api/ | S |
| P1-9 | Kiểm tra dist/ có khớp src/ không so file/mtime | apps/api/, apps/web/, apps/worker/ | M |
| P1-10 | Kiểm tra migration sync với schema.prisma | prisma/ | M |

## Priority P2 (Trung bình - làm trong tháng)

| # | Việc cần làm | File liên quan | Công sức |
|---|-------------|--------------|----------|
| P2-1 | Hoàn thiện AutomationModule service/routes | apps/api/src/modules/automation/ | M |
| P2-2 | Hoàn thiện ConverterModule | apps/api/src/modules/converter/ | M |
| P2-3 | Hoàn thiện Sidebar links trùng khớp với app/ | apps/web/app/ | S |
| P2-4 | Thêm remaining endpoints documentation (Swagger) | apps/api/ | M |
| P2-5 | Kiểm tra và đồng bộ package exports không dùng | packages/shared/, packages/validators/ | M |
| P2-6 | Thêm monitoring cho BullMQ queues (success/fail rate) | apps/worker/src/index.ts | M |
| P2-7 | Đọc và verify seed.ts content | prisma/seed/seed.ts | S |
| P2-8 | Kiểm tra every API route có DOC chưa (Swagger/OpenAPI) | apps/api/ | M |

## Priority P3 (Thấp - dọn dẹp)

| # | Việc cần làm | File liên quan | Côngức |
|---|-------------|--------------|--------|
| P3-1 | Xoá hoặc đưa file rác vào .gitignore (output.txt, log.txt, tsconfig.tsbuildinfo, fix_*.js) | Gốc monorepo | S |
| P3-2 | Chạy `pnpm -r exec tsc --noEmit` và ghi số lỗi theo package | Toàn bộ | M |
| P3-3 | Chạy `pnpm lint` và ghi số lỗi | Toàn bộ | M |
| P3-4 | Kiểm tra và dọn dẹp dead code từ madge/knip result | Toàn bộ | M |
| P3-5 | Cập nhật .env.example với tên biến quan trọng (không giá trị) | Root .env.example | S |
| P3-6 | Review middleware/guard coverage và bổ sung nếu thiếu | apps/api/src/ | M |
| P3-7 | Kiểm tra crypto.ts ENCRYPTION_KEY có thực hiện trong production không | packages/shared/crypto.ts | S |

## Tổng kết: 5 việc nên làm đầu tiên

1. **P0-3**: Đ bảo .env không bị commit lên git (ngay khi chạy audit)
2. **P0-4**: Cập nhật ENCRYPTION_KEY production (không dùng fallback mặc định)
3. **P0-5**: Thêm rate-limit middleware cho API quan trọng
4. **P1-3**: Verify Campaigns page tồn tại hoặc xóa link sidebar
5. **P1-8**: Chạy knip để tìm code chết và báo cáo

## Bảng tóm tắt trạng thái hệ thống

| Khu vực | File đã duyệt | Lõi (🔴) | Cao (🟠) | Trung bình (🟡) | Thấp (⚪) | Rác/không cần (⚫) |
|--------|--------------|---------|---------|----------------|----------|-------------------|
| API (NestJS) | 01-api.md | 2 | 3 | 5 | 1 | 1 |
| Web (Next.js) | 02-web.md | 0 | 2 | 3 | 2 | 1 |
| Worker (BullMQ) | 03-worker.md | 0 | 2 | 3 | 2 | 0 |
| Packages | 04-packages.md | 0 | 1 | 3 | 1 | 1 |
| Prisma DB | 05-prisma-db.md | 0 | 2 | 3 | 1 | 0 |
| Root Config | 06-root-config-rac.md | 0 | 1 | 2 | 3 | 3 |
| Bảo mật | 07-bao-mat-env.md | 2 | 3 | 2 | 0 | 0 |
| Tổng cộng | 7 files | 4 | 14 | 21 | 12 | 5 |

## Next steps

1. Báo cáo này đã được lưu vào `docs/audit/`
2. Theo thứ tự P0 → P3, bắt đầu thực hiện các việc
3. Sau khi hoàn thành từng file, đánh dấu và cập nhật tiến độ
4. Cuối cùng chạy lại `pnpm -r exec tsc --noEmit` và `npx knip` để verify