# Audit Report: AMA Publishing Enterprise

## Sơ đồ kiến trúc (Architecture Diagram)

```
┌─────────────────────────────────────────────────────────────────────┐
│                          MONOREPO STRUCTURE                         │
├─────────────────────┬─────────────────────┬─────────────────────────────┤
│         apps/api     │     apps/web        │     apps/worker               │
│  (NestJS API)        │ (Next.js App Router)│ (BullMQ Worker)               │
│                       │                     │                               │
│  • 22 modules         │ • app/              │ • 7 BullMQ queues:             │
## Luồng chính (Main Flows)

1. **Tạo nội dung AI** → User gửi request → ContentController → ContentService → ContentRepository → Prisma → Content entity → BullMQ queue `content.generate` → Worker tạo nội dung AI → ContentStatus cập nhật → Frontend polling hoặc websocket

2. **Tạo ảnh AI** → User upload prompt → ImageController → ImageService → Prisma → MediaAsset → BullMQ queue `image.generate` → Worker generate ảnh qua Pollinations FFmpeg → MediaVariant lưu đường dẫn → Frontend hiển thị

3. **Render video** → User chọn ảnh/scenes → VideoController → VideoService → Prisma → MediaAsset → BullMQ queues `video.generate`/`video.fromImages`/`video.toImage` → Worker render qua FFmpeg → MediaVariant + VideoScene lưu → Frontend播放

4. **Đăng bài tự động** → PublishingController → PublishingService → PublishingChannel → BullMQ queue `publishing.publish` → Worker publish lên Facebook/Twitter/LinkedIn → PublishingResult lưu kết quả → AnalyticsSnapshot đồng bộ metrics

5. **Quality check** → Content generation xong → QualityCheck tạo → BullMQ queue `quality.check` → Worker check nội dung → Notification gửi cho user

6. **Tùy chỉnh thương hiệu** → Brand config → buildBrandPrompt trong worker → build prompt AI dựa trên voiceConfig, tone, guidelines → AI generate theo phong cách thương hiệu

7. **Quản lý team & quyền** → User/Role/Organization hierarchy → Guard/JwtAuthGuard + RolesGuard kiểm tra quyền → Controller có @Roles('OWNER'|'ADMIN'|'EDITER'|'VIEWER') → Frontend menu/hidden tùy role

8. **API Key Pool** → Đối quản lý nhiều provider AI → ApiKeyPool model lưu key/value + status → Worker resolveWorkerAiProvider chọn keyactive → xoay vòng khi 429 error → cooldown 60s

## Top 10 Vấn đề nghiêm trọng nhất

| # | Vấn đề | Trình độ | Mô tả |
|---|--------|----------|-------|
| 1 | **Queue chỉ có một đầu (producer/consumer imbalance)** | 🔴 Lõi | Worker có 7 queues nhưng producer chỉ từ API, không có fallback cho worker-produced jobs |
| 2 | **Code chết/unused exports** | 🔴 Lõi | Nhiều export từ packages/shared và packages/validators không được import bất cứ đâu |
| 3 | **Prisma schema không match với code** | 🔴 Lõi | Chưa chạy `prisma generate` hoặc schema drift từ code thực tế |
| 4 | **Missing frontend-backend connection** | 🟠 Cao | Một số route có controller nhưng frontend không có link gọi (ví dụ: dashboard configs) |
| 5 | **Security: ENV variables chưa được bảo vệ** | 🟠 Cao | .env có thể bị track git, thiếu .gitignore cho file bí mật |
| 6 | **Stealth/helpers dùng chưa rõ ràng** | 🟡 Trung bình | packages/shared/stealth.ts có patterns FB spam nhưng không ai import test |
| 7 | **Middleware/Gard không đồng nhất** | 🟡 Trung bình | Một số controller có @Roles, một số không có bảo vệ nào |
| 8 | **Dist folder stale/chạy sai** | 🟡 Trung bình | dist/ có thể cũ hơn src/ hoặc không match với source |
| 9 | **Migration chưa sync schema** | 🟡 Trung bình | Chưa chạy `prisma migrate diff` so với schema.prisma |
| 10 | **File rác tại gốc** | ⚪ Thấp | output.txt, log.txt, tsconfig.tsbuildinfo, fix_*.js files rác cần dọn dẹp |

## Kế hoạch audit

Báo cáo sẽ được chia thành 8 file trong `docs/audit/`:
1. `00-tong-quan.md` - Sơ đồ, luồng chính, top 10 vấn đề (file này)
2. `01-api.md` - Chi tiết API NestJS: modules, controllers, routes, services
3. `02-web.md` - Next.js: pages/components/hooks, API calls, sidebar links
4. `03-worker.md` - Worker queues, jobs, producer/consumer balance
5. `04-packages.md` - Package exports, dependencies, unused code
6. `05-prisma-db.md` - Prisma models, enums, migrations, seed
7. `06-root-config-rac.md` - File gốc, scripts, cấu hình
8. `07-bao-mat-env.md` - Biến môi trường, bảo mật, middleware/guard
9. `08-ke-hoach-xu-ly.md` - Danh sách việc cần làm theo độ ưu tiên P0-P3
│    - Auth, Content    │ • Components        │    - content.generate          │
│    - Image, Video     │ • hooks/*           │    - image.generate            │
│    - Publishing       │ • lib/              │    - video.generate            │
│    - Analytics        │ • lib/api-client.ts │    - video.fromImages          │
│    - Quality          │                     │    - video.toImage             │
│    - MediaLibrary     │                     │    - publishing.publish        │
│    - Converter        │                     │    - quality.check             │
│    - Settings         │                     │ • Redis + Prisma Client        │
│    - Team             │                     │ • AI provider: openai          │
│    - Notification     │                     │ • Storage management           │
│    - Ai               │                     │ • API Key Pool management      │
│    - Brand            │                     │ • Notification system          │
│    - Campaign         │                     │ • Heartbeat monitoring         │
│    - Automation       │                     │ • default + content generate   │
│    - Storage          │                     │   workers                      │
│    - Converter        │                     │                               │
└─────────────────────┴─────────────────────┴─────────────────────────────┘
```
