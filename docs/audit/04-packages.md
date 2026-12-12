# Audit Report: Packages

## Tổng quan

- **@ama/shared**: Types, crypto, stealth helpers
- **@ama/ai-engine**: AI provider abstraction, OpenAI
- **@ama/validators**: Zod schemas cho User, Organization, Brand

## @ama/shared

### Mô tả
Shared types và helpers dùng chung giữa API, Web và Worker.

### Export (từ src/index.ts)
| Export | Mô tả | Đang import không? |
|--------|-------|-------------------|
| HealthCheckResponse | Interface response health check | ❓ |
| ApiResponse<T> | Interface response API | ❓ |
| PaginationParams | Pagination params | ❓ |
| PaginatedResponse<T> | Paginated response | ❓ |
| toStaticUrl | Function format static URL | ✅ Có thể |
| encryptSecret | Encrypt sensitive data | ✅ Worker/API dùng |
| decryptSecret | Decrypt sensitive data | ✅ Worker/API dùng |
| maskSecret | Mask secret for display | ✅ Có dùng |
| findMonorepoRoot | Find monorepo root | ⚠️ Internal function |
| resolveStorageRoot | Resolve storage root path | ✅ Worker/API dùng |
| FLAGGED_PATTERNS | Regex patterns FB spam | ⚠️ stealth.ts |
| cleanTextForFacebook | Clean text for FB | ✅ Có import test |
| randomDelay | Random delay 3-12s | ⚠️ Có import test |
| getRotatingProxies | Get proxies từ env | ⚠️ Cấu hình chưa |
| pickProxy | Pick random proxy | ⚠️ Cấu hình chưa |

### Kiểm tra import
- **Worker (index.ts)**: Import `cleanTextForFacebook`, `randomDelay`, `pickProxy`, `decryptSecret`, `resolveStorageRoot`
- **API**: Cần kiểm tra import encryptSecret/decryptSecret
- **Web**: Cần kiểm tra import stealth/helpers

### Trạng thái
- ✅ **crypto.ts**: Được dùng tại worker (decryptSecret key API) và có thể dùng API
- ✅ **stealth.ts**: Patterns FB spam, nhưng cần kiểm tra import
- ⚠️ **findMonorepoRoot**: Function internal có thể chưa được export hợp lý
- ✅ **resolveStorageRoot**: Quan trọng, dùng bởi worker và API

## @ama/ai-engine

### Mô tả
AI provider abstraction layer, tương thích với OpenAI và các provider khác.

### Export (từ src/index.ts)
Cần đọc file index.ts của package này.

### Kiểm tra import
- **API (api/package.json)**: `@ama/ai-engine`: workspace:^
- **Worker (worker/package.json)**: `@ama/ai-engine`: `*`
- **Modules API**: AiModule import từ package này

### Trạng thái
- ✅ Đang được dùng bởi cả API và Worker
- ✅ Abstraction layer tốt cho multiple AI providers
- ⚠️ Chỉ depend vào openai@^4.28.0, chưa có fallback provider khác

## @ama/validators

### Mô tả
Zod schemas cho validation user, organization, brand.

### Export (từ src/index.ts)
| Schema | Fields | Import từ đâu? |
|--------|--------|---------------|
| userSchema | email, password, role | ✅ API dùng |
| organizationSchema | name | ✅ API dùng |
| brandSchema | name, voiceConfig | ✅ API + Worker dùng |

### Type exports
- UserInput = z.infer<typeof userSchema>
- OrganizationInput = z.infer<typeof organizationSchema>
- BrandInput = z.infer<typeof brandSchema>

### Kiểm tra import
- **API**: ContentModule import brandSchema từ validators
- **Worker**: buildBrandPrompt dùng brand config từ DB, validate không rõ
- **Web**: Forms dùng zod schemas từ validators

### Trạng thái
- ✅ **userSchema**: Đang dùng cho auth registration/login validation
- ✅ **organizationSchema**: Đang dùng cho org creation
- ✅ **brandSchema**: Đang dùng cho brand creation (API + Worker)
- ⚠️ Chưa kiểm tra có validate toàn bộ input không (ví dụ: content create, campaign create)

## File rác / cần dọn dẹp

| File | Vị trí | Mô tả | Gợi ý |
|------|--------|-------|-------|
| fix_types.js | Gốc | Fix types script rác | 📝 Xoá hoặc .gitignore |
| fix_website_profile.js | Gốc | Fix website profile rác | 📝 Xoá hoặc .gitignore |
| remove-bom.js | Gốc | Remove BOM script | 📝 Xoá hoặc .gitignore |
| debug-prisma.js | Góc | Debug script | 📝 Xoá |
| output.txt | Gốc | Output file | 📝 Xoá |
| log.txt | Gốc | Log file | 📝 Xoá |
| tsconfig.tsbuildinfo | Gốc | TypeScript build info | ⚫ Rác / .gitignore |
| docker-compose.yml | Góc | Docker config | 📍 Giữ nếu dev cần |
| .npmrc | Gốc | npm config | 📍 Giữ nếu cần |
