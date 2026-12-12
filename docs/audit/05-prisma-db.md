# Audit Report: Prisma Database

## Tổng quan

- **Schema**: prisma/schema.prisma (file chuẩn)
- **Generator**: prisma-client-js
- **Provider**: PostgreSQL
- **Migrations**: Chưa xác định đang dùng migration nào
- **Seed**: Chưa đọc seed.ts

## Models & Enums (từ schema.prisma)

### Enums

| Enum | Giá trị | Sử dụng |
|------|---------|---------|
| UserStatus | PENDING, ACTIVE, REJECTED | Model User |
| Role | OWNER, ADMIN, MANAGER, EDITOR, DESIGNER, REVIEWER, APPROVER, PUBLISHER, VIEWER | Model User, Membership |
| ContentStatus | DRAFT, GENERATING, GENERATED, NEEDS_REVIEW, APPROVED, SCHEDULED, PUBLISHING, PUBLISHED, FAILED, REJECTED, ARCHIVED | Model Content |
| CampaignStatus | DRAFT, ACTIVE, PAUSED, COMPLETED, CANCELLED | Model Campaign |
| MediaType | IMAGE, VIDEO, AUDIO, DOCUMENT | Model MediaAsset |
| MediaStatus | GENERATING, GENERATED, FAILED, APPROVED | Model MediaAsset |
| QualityCheckStatus | PENDING, RUNNING, PASSED | Model QualityCheck |
| PublishingStatus | PENDING, PROCESSING, PUBLISHED, FAILED, CANCELLED | Model PublishingJob |
| JobStatus | PENDING, PROCESSING, COMPLETED, CANCELLED | Model ExtractJob |
| ExtractMethod | ALL, INTERVAL, SMART | Model ExtractJob |

### Models quan trọng

| Model | Fields quan trọng | Quan hệ |
|-------|-----------------|---------|
| User | id, email (unique), passwordHash, role, organizationId, status, contents, notifications | ➔ Organization (1-n), Content (1-n), Notifications (1-n) |
| Organization | id, name, users, brands, campaigns, contents, mediaAssets, teams | ➔ User (1-n), Brand (1-n), Campaign (1-n) |
| Brand | id, name, description, voiceConfig, contents, campaigns, mediaAssets | ➔ Organization (1-n), Content (1-n), Campaign (1-n) |
| Campaign | id, name, budget, status, brandId (optional), contents | ➔ Organization (1-n), Brand (optional), Content (1-n) |
| Content | id, title, status, prompt, userId?, brandId?, campaignId?, versions, variants | ➔ User (optional), Brand (optional), Campaign (optional) |
| MediaAsset | id, title, type, status, prompt, tags, variants, provenance | ➔ Organization (1-n), Brand (optional), Collection (optional) |
| ContentVersion | id, versionNumber, body, aiProvider, aiModel, tokensUsed | ➔ Content (1-n) |
| ContentVariant | id, variantNumber, body, strategy, score | ➔ Content (1-n) |
| MediaVariant | id, variantNumber, storagePath, fileName, mimeType, fileSize | ➔ MediaAsset (1-n) |
| Notification | id, type, title, message, resourceType, resourceId, read | ➔ User (optional), Organization (1-n) |
| PublishingJob | id, status, priority, captionOverride, scheduledAt, completedAt | ➔ Organization (1-n), Content (1-n), Channel (1-n) |

## Kiểm tra schema có bị drift không

### Cần kiểm tra
- `prisma migrate diff` so với database hiện tại
- `prisma generate` đã chạy chưa (để tạo client mới)
- Schema có match với code TypeScript không

### Cần đọc
- seed.ts xem seed gì
- Migration files có tồn tại không
- `prisma migrate status` output

## Migration so sánh

### Files cần check
- schema.prisma (file chuẩn)
- schema_backup.prisma
- schema_working.prisma
- schema.prisma.bak

### Mục đích
Xác định file nào là bản chuẩn nhất và có khớp với database hiện tại hay không.

## Seed (chưa đọc)

### Cần đọc: prisma/seed/seed.ts
- Seed bao nhiêu records
- Models nào được seed
- Dùng cho môi trường dev/test nào

## Kết luận Prisma

### ✅ Tốt
- 50+ models và enums được định nghĩa rõ ràng
- Quan hệ giữa models được thiết kế kỹ lưỡng (Cascade, SetNull)
- Enum values đầy đủ cho ContentStatus, CampaignStatus, v.v.
- Model AuditLog track thay đổi

### ⚠️ Cần kiểm tra
- Chưa chạy `prisma migrate diff` so với DB thực tế
- Chưa kiểm tra schema drift
- Chưa đọc seed.ts
- Chưa verify migration files có khớp không

### 💡 Gợi ý
- Chạy `prisma generate` để tạo client mới
- Chạy `prisma migrate status` xem migration hiện trạng
- Chạy `prisma migrate diff` so với database
- Đọc prisma/seed/seed.ts để biết seed records
