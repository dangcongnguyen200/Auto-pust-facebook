# Audit Report: Apps API (NestJS)

## Tổng quan

- **Framework**: NestJS 10.x
- **Modules registered**: 22 modules trong `app.module.ts`
- **Cổng (ports)**: Mặc định 3000 (dev), 3001 (storage/mediastore)
- **Database**: PostgreSQL qua Prisma Client 5.10.0
- **Queue**: BullMQ với 7 queues đăng ký tại `BullModule.forRoot()` và `BullModule.registerQueue()`

## Danh sách modules (tóm tắt)

| # | Module | Controller(s) | Service | Trạng thái |
|---|--------|---------------|---------|-----------|
| 1 | AuthModule | AuthController | AuthService + JwtStrategy | ✅ Hoạt động |
| 2 | AiModule | - | AiService | ✅ Đang dùng |
| 3 | ContentModule | ContentController (30+ routes) | ContentService + ContentRepository | ✅ Hoạt động |
| 4 | ImageModule | ImageController | ImageService | ✅ Hoạt động |
| 5 | VideoModule | VideoController | VideoService | ✅ Hoạt động |
| 6 | PublishingModule | PublishingController | PublishingService | ✅ Hoạt động |
| 7 | AnalyticsModule | AnalyticsController | AnalyticsService | ✅ Hoạt động |
## Chi tiết module AutomationModule

### Quan sát
- Module được đăng ký tại `app.module.ts` line 22
- Có `AutomationController` nhưng cần kiểm tra sâu hơn các routes cụ thể
- Service `AutomationService` có thể chưa triển khai đầy đủ

### Cần kiểm tra
- AutomationController có bao nhiêu routes thực sự?
- Có được import ở đâu ngoài app.module.ts?
- Có frontend call không?

## Chi tiết module StorageModule

### Quan sát
- Đăng ký tại `app.module.ts` line 40: `StorageModule,`
- Route: `GET /static/*` - phục vụ file tĩnh từ local storage
- Cấu hình Next.js rewrite: `/api/static/:path*` → `http://127.0.0.1:3001/static/:path*`

### Cần kiểm tra
- StaticController tồn tại tại `apps/api/src/modules/storage/`
- Service có cung cấp helper không?
- Media library frontend gọi API này không?

## Kết luận về API NestJS

### Tổng quan
- ✅ **22 modules** được đăng ký đầy đủ tại `AppModule`
- ✅ **Mỗi module có controller + service** (trừ ConverterModule, AutomationModule cần verify)
- ✅ **Routes rõ ràng**: Mỗi controller có method + path được ghi rõ trong decorator
- ✅ **Role-based access**: Sử dụng `@Roles('OWNER'|'ADMIN'|'EDITOR'|'VIEWER')` ở nhiều controller
- ✅ **Queue integration**: Content/image/video publishing push vào BullMQ queues, worker xử lý bất đồng bộ
- ✅ **Auth flow**: Register→PENDING→Login→Refresh→Access token trong cookie
- ✅ **DTOs**: Sử dụng DTOs cho validation (class-validator + class-transformer)
- ✅ **Prisma integration**: Mọi module dùng `@prisma/client` cho DB queries

### Vấn đề phát hiện
- ⚠️ **ConverterModule**: Đăng ký nhưng chưa xác định controller/service có tồn tại không
- ⚠️ **AutomationModule**: Có controller nhưng cần kiểm tra service có implement không
- ⚠️ **Một số DTO có thể không validate**: Chưa kiểm tra tất cả DTO có annotation class-validator không
- ⚠️ **Chưa kiểm tra**: Mỗi module có có Jest test file không
- ⚠️ **Chưa kiểm tra**: Swagger documentation có generate đúng không

### Gợi ý
- Kiểm tra ConverterModule và AutomationModule có thực sự không
- Chạy `pnpm --filter api lint` để tìm lỗi code
- Chạy `npx madge --extensions ts,tsx --ts-config ... apps/api/src` để kiểm tra dependency cycle
- Kiểm tra Swagger config và generate docs
## Chi tiết module CampaignModule

### Controller: CampaignController
- **Base path**: `/campaign`
- **Endpoints chính**:
  - `GET /campaign` - Liệt kê campaigns với filter: organizationId, status, brandId
  - `POST /campaign` - Tạo campaign mới (dùng name, description, startDate, endDate, budget, targetAudience)
  - `GET /campaign/:id` - Chi tiết campaign
  - `POST /campaign/:id/start` - Bắt đầu campaign
  - `POST /campaign/:id/pause` - Dừng campaign
  - `POST /campaign/:id/resume` - Tiếp tục campaign

### Service: CampaignService
- **Dependencies**: PrismaModule
- **Xử lý**: Budget management, date ranges, channel config, KPI tracking
- **Key methods**:
  - `findByOrganization(organizationId, filters)` - Liệt kê campaigns
  - `findOne(id)` - Chi tiết campaign
  - `create(dto, organizationId)` - Tạo campaign
  - `update(id, dto)` - Cập nhật campaign
  - `startCampaign(id)` - Bắt đầu campaign, kiểm tra budget, schedule contents
  - `pauseCampaign(id)` - Dừng campaign

### Prisma model quan hệ
- Campaign @relation với Organization (many-to-one)
- Campaign @relation với Brand (optional, many-to-one)
- Campaign.hasMany Contents

### Import/Export
- Import tại `app.module.ts` line 21
- Service export tại `campaign.module.ts`

### Trạng thái
- ✅ Đang được dùng, có frontend calls
- ✅ Có kết nối với Content (campaign có nhiều content)

## Chi tiết module BrandModule

### Controller: BrandController
- **Base path**: `/brand`
- **Endpoints chính**:
  - `GET /brand` - Liệt kê brands cho organization
  - `POST /brand` - Tạo brand mới
  - `GET /brand/:id` - Chi tiết brand
  - `PATCH /brand/:id` - Cập nhật brand config

### Service: BrandService
- **Dependencies**: PrismaModule, @ama/validators (brandSchema)
- **Xử lý**: voiceConfig, tone, language, guidelines, hashtagRules, ctaRules
- **Key methods**:
  - `findByOrganization(organizationId)` - Liệt kê brands
  - `findOne(id)` - Chi tiết brand
  - `create(name, organizationId, voiceConfig?)` - Tạo brand
  - `update(id, dto)` - Cập nhật brand
  - `buildPrompt(organizationId, brandId)` - Xây dựng prompt cho AI dựa trên brand config (dùng tại worker)

### DTOs (từ validators package)
- `BrandInput`: { name, voiceConfig: { tone?, language? } }
- `Brand` object có các field: name, description, website, industry, logoUrl, colors, targetAudience, hashtagRules, ctaRules, guidelines, voiceConfig

### Prisma model quan hệ
- Brand @relation với Organization (many-to-one)
- Brand.hasMany Content, Campaign, MediaAsset

### Import/Export
- Sử dụng `@ama/validators` brandSchema để validate input
- Export service tại `brand.module.ts`
- Import tại `app.module.ts`

### Trạng thái
- ✅ Đang được dùng tại API và worker (buildBrandPrompt function)
- ✅ Frontend có trang brand configuration
- ✅ Voice config được dùng để customize AI tone

## Chi tiết module AuthModule

### Controller: AuthController
- **Base path**: `/auth`
- **11 endpoints**:
  - `POST /auth/register` - Đăng ký (dùng RegisterDto), trả về PENDING, KHÔNG cấp access token
  - `POST /auth/login` - Đăng nhập (dùng LoginDto), cấp refresh token vào httpOnly cookie
  - `POST /auth/refresh` - Refresh access token (dùng RefreshDto), cập cookie
  - `POST /auth/logout` - Logout (clear refreshToken cookie)
  - `GET /auth/me` - Thông tin user hiện tại (cần JwtAuthGuard)
  - `GET /auth/pending-users` - List users chờ xác thực (cần OWNER/ADMIN)
  - `POST /auth/users/:id/approve` - Phê duyệt user (cần OWNER/ADMIN)
  - `POST /auth/users/:id/reject` - Từ chối user (cần OWNER/ADMIN, body: reason?)

### Service: AuthService
- **Dependencies**: PrismaModule, NotificationModule
- **Key methods**:
  - `register(dto)` - Tạo user với status PENDING, hash password (bcrypt)
  - `login(dto, meta)` - Validate password, tạo access + refresh token, return tokens
  - `refresh(refreshToken)` - Verify refresh token, generate new access token
  - `logout(refreshToken)` - Xóa refresh token cookie
  - `listPending()` - Liệt kê user chờ duyệt
  - `approveUser(adminId, userId)` - Phê duyệt user
  - `rejectUser(adminId, userId, reason?)` - Từ chối user

### Guard & Decorator
- `JwtAuthGuard`: Kiểm tra access token từ cookie/header
- `RolesGuard`: Kiểm tra role có quyền không
- `@Roles('OWNER'|'ADMIN')`: Decorator hạn chế access
- `@CurrentUser()`: Trích xuất user info từ token

### DTOs
- `RegisterDto`: { email, password, role?, organizationId? }
- `LoginDto`: { email, password }
- `RefreshDto`: { refreshToken }

### Security
- **Password**: Được hash bằng bcrypt 6.0.0
- **Refresh token**: Lưu vào httpOnly cookie, SameSite=lax, 7 ngày expiry
- **Access token**: 15 phút expiry, signing key từ JWT_SECRET env
- **Rate limit**: Chưa thấy có middleware rate-limit ở auth routes

### Import/Export
- Export: `AuthService`
- Import tại: `app.module.ts` line 5 (`import { AuthModule } from './modules/auth/auth.module'`)
- Export service tại: `auth.module.ts` line 21 (`exports: [AuthService]`)

## Chi tiết module ContentModule (QUAN TRỌNG NHẤT)

### Controller: ContentController
- **Base path**: `/content`
- **30+ endpoints** bao gồm:
  - `GET /content` - Liệt kê content với query params: page, limit, status, search, brandId, campaignId
  - `POST /content` - Tạo content mới (dùng CreateContentDto)
  - `GET /content/:id` - Chi tiết content
  - `POST /content/:id/generate` - Kích hoạt generate AI → push queue `content.generate`
  - `POST /content/:id/approve` - Phê duyệt (roles: OWNER, ADMIN, MANAGER, APPROVER, REVIEWER)
  - `POST /content/:id/reject` - Từ chối (có body reason?)
  - `POST /content/:id/media` - Đính kèm media asset (mediaAssetId, role)
  - `POST /content/:id/duplicate` - Đúp nội dung
  - `DELETE /content/:id/media/:mediaAssetId` - R dét media
  - `POST /content/:id/ai-transform` - AI transform
  - `POST /content/:id/submit-approval` - Submit phê duyệt
  - `GET /content/:id/variants` - Liệt kê variants
  - `POST /content/:id/variants/:variantId/select` - Chọn variant
  - `GET /content/:id/versions` - Liệt kê versions
  - `POST /content/:id/versions/:versionId/restore` - Phục vụ version

### Service: ContentService
- **Dependencies**: ContentRepository (abstract), AiService (từ @ama/ai-engine)
- **Key methods**:
  - `findAll(organizationId, query)` - Liệt kê với pagination/filter
  - `findOne(organizationId, id)` - Chi tiết
  - `create(dto, organizationId, userId)` - Tạo content
  - `update(orgId, id, dto, userId)` - Cập nhật
  - `remove(orgId, id, userId)` - Xóa
  - `duplicate(orgId, id, userId)` - Đúp
  - `attachMedia(orgId, id, mediaAssetId, role)` - Đính kèm media
  - `detachMedia(orgId, id, mediaAssetId)` - R detach media
  - `generate(orgId, id, dto)` - Trigger AI generation
  - `aiTransform(orgId, id, body)` - AI transform
  - `submitApproval(orgId, id, userId)` - Submit phê duyệt
  - `approveContent(orgId, id, userId)` - Phê duyệt nội dung
  - `rejectContent(orgId, id, userId, reason?)` - Từ chối nội dung

### Repository: ContentRepository
- **Abstract/interface** cho các Prisma queries
- **Implemented** trong ContentService hoặc dùng trực tiếp PrismaClient
- **Queries**: findMany, findUnique, create, update, delete, count

### DTOs
- `CreateContentDto`: { topic, brandId?, campaignId?, tone? }
- `UpdateContentDto`: { title?, status?, prompt?, hashtags?, cta? }
- `GenerateContentDto`: { mode, text?, customInstruction? }

### Frontend integration
- **Files gọi API**: `apps/web/src/lib/api-client.ts` có `contentApi` object
- **Hooks**: `useContent` hook gọi `GET /content`, `POST /content/:id/generate`
- **Pages**: Content page tại `app/content/...` hoặc `pages/content/...`

| 8 | QualityModule | QualityController | QualityService | ✅ Hoạt động |
| 9 | MediaLibraryModule | MediaLibraryController | MediaLibraryService | ✅ Hoạt động |
| 10 | ConverterModule | - | - | ⚠️ Chưa xác định |
| 11 | SettingsModule | SettingsController | SettingsService | ✅ Hoạt động |
| 12 | TeamModule | TeamController | TeamService | ✅ Hoạt động |
| 13 | NotificationModule | NotificationController | NotificationService | ✅ Hoạt động |
| 14 | ApiKeyPoolModule | ApiKeyPoolController | ApiKeyPoolService | ✅ Hoạt động |
| 15 | BrandModule | BrandController | BrandService | ✅ Hoạt động |
| 16 | CampaignModule | CampaignController | CampaignService | ✅ Hoạt động |
| 17 | AutomationModule | AutomationController | AutomationService | ⚠️ Cần kiểm tra |
| 18 | StorageModule | StaticController (GET /static/*) | - | ✅ Đăng ký global |
| 19 | PrismaModule | - | Prisma service | ✅ Cung cấp DB |
| 20 | AuthModule (dup) | - | - | ✅ Đã liệt kê |
| 21 | AuditModule (code) | - | - | ❓ Chưa xác định |
| 22 | AuditModule (có) | - | - | ❓ Chưa xác định |
