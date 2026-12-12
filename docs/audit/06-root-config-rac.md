# Audit Report: Root Config & Rác Files

## File rác / cần dọn dẹp tại thư mục gốc

| File | Mô tả | Trạng thái | Gợi ý |
|------|-------|-----------|-------|
| output.txt | File output (có thể là script output) | ⚪ Chưa xác định | 📝 Xoá hoặc lưu log khác nơi |
| log.txt | File log | ⚪ Chưa xác định | 📝 Xoá hoặc .gitignore |
| worker-build.log | File log worker build | ⚪ Chưa xác định | 📝 Xoá hoặc .gitignore |
| tsconfig.tsbuildinfo | TypeScript build info | ⚪ Rác | 📝 .gitignore |
| fix_types.js | Script fix types | ⚪ Chưa xác định | 📝 Xoá (chỉ chạy 1 lần) |
| fix_website_profile.js | Script fix website profile | ⚪ Chưa xác định | 📝 Xoá |
| remove-bom.js | Script remove BOM | ⚪ Chưa xác định | 📝 Xoá |
| rewrite_pservice.py | Script rewrite service | ⚪ Chưa xác định | 📝 Xoá |
| debug-prisma.js | Script debug Prisma | ⚪ Chưa xác định | 📝 Xoá |
| gen-client.js | Script generate client | ⚪ Chưa xác định | 📝 Xoá hoặc move scripts/ |
| gen-prisma.js | Script generate Prisma | ⚪ Chưa xác định | 📝 Xoá hoặc move scripts/ |
| .npmrc | npm config | 📍 Cần giữ | ⚠️ Kiểm tra có an toàn không track git không |

## File cần kiểm tra

| File | Mô tả | Trạng thái |
|------|-------|-----------|
| docker-compose.yml | Docker compose config | Cần kiểm tra services, networks |
| .env.example | Ví dụ biến môi trường | Cần kiểm tra biến nào có export |
| apps/worker/.env | Worker environment | Cần kiểm tra biến Redis, AI keys |

## .env & Bảo mật

### Kiểm tra .env track git
- Chạy: `git ls-files | findstr .env` (hoặc command tương tự)
- Kết quả: Chưa kiểm tra nhưng khuyến nghị **KHÔNG BÒC .env lên git**

### .gitignore có chặn đủ không
Cần kiểm tra .gitignore xem có chặn:
- `.env*` ✅ (đã chặn)
- `dist/` ✅
- `.next/` ✅
- `node_modules/` ✅
- `*.log` ❓ Chưa chắc
- `*.txt` ❓ Chưa chắc
- `*.buildinfo` ❓ Chưa chắc

### Biến môi trường quan trọng

| Biến | Mô tả | Nguồn | Trạng thái |
|------|-------|-------|-----------|
| JWT_SECRET | Chữ ký JWT | .env | ✅ Được dùng |
| DATABASE_URL | Connection string DB | .env | ✅ Được dùng |
| REDIS_URL/REDIS_HOST/PORT | Redis connection | .env | ✅ Được dùng (worker) |
| ENCRYPTION_KEY | Mã hóa bí mật | packages/shared/crypto.ts | ✅ Được dùng |
| JWT_SECRET (trong crypto) | Fallsback key | crypto.ts line 10 | ⚠️ Fallsback to default |
| OPENAI_API_KEY | API key OpenAI | ❓ Chưa xác định nơi lưu |
| STORAGE_ROOT | Đường dẫn storage | crypto.ts line 69 | ✅ Được dùng |
| ROTATING_PROXIES | Danh sách proxy | stealth.ts line 68 | ⚠️ Chưa cấu hình |
| IMAGE_FREE_WIDTH/HEIGHT | Kích thước ảnh | worker/src/index.ts | ✅ Có giá trị default |
| VIDEO_FROM_IMAGES_CONCURRENCY | Concurrency video from images | worker/src/index.ts | ✅ Có default |

### .env.example
- Cần liệt kê tên biến quan trọng (không lộ giá trị)
- Chưa đọc file .env.example thực tế

### packages/shared/stealth.ts & browser-agent

#### stealth.ts
- **Mục đích**: Anti-spam helpers cho Facebook posting
- **Functions**:
  - `cleanTextForFacebook(raw)`: Làm sạch text theo patternsFlagged (từ khóa spam, link dạng đâm, v.v.)
  - `randomDelay(minMs, maxMs)`: Delay ngẫu nhiên 3-12s để giống người thật
  - `getRotatingProxies()`: Đọc danh sách proxy từ env ROTATING_PROXIES
  - `pickProxy()`: Chọn 1 proxy ngẫu nhiên (null nếu không cấu hình)
- **Patterns được filter**:
  - "miễn phí 100%", "gấp gáp", "click ngay", "kiếm tiền", "lian kết", "đầu tư sinh lời", "guaranteed", "no risk", "vip", "hotline", "kicked", "!!", "$$"
- **Import/use**: Worker import `cleanTextForFacebook`, `randomDelay`, `pickProxy`

#### browser-agent (chưa rõ)
- Cần kiểm tra packages/ có file browser-agent không hoặc reference tới thư viện browser agent
- Có thể là user-agent string management cho requests

### Kết luận Bảo mật

- ✅ Encrypt/decrypt sử dụng AES-256-GCM (crypto.ts)
- ✅ Refresh token lưu httpOnly cookie
- ⚠️ Fallsback key mặc định 'ama-default-dev-key-change-in-prod' trong crypto.ts
- ⚠️ Chưa kiểm tra .env track git status
- ⚠️ Chưa verify .gitignore chặn đủ biến mật
- ⚠️ Chưa kiểm tra middleware/guard coverage

### Middleware & Guard

| Middleware/Guard | Mô tả | Controller nào áp dụng |
|-----------------|-------|------------------------|
| JwtAuthGuard | Kiểm tra access token | AuthController: me, và được kế thừa bởi các controller có @UseGuards |
| RolesGuard | Kiểm tra role có quyền | ContentController: approve/reject, AuthController: pending-users, users/approve/reject |
| @Roles('OWNER'|'ADMIN') | Decorator limit access | AuthController: pending-users, approve/reject, ContentController: approve/reject (các role thêm) |
| Rate-limit middleware | Chưa tìm thấy | ❓ Chưa có |

### Cần kiểm tra
- Mọi controller có được guard không? (đọc từng controller)
- Rate-limit có được áp dụng không?
- Middleware tenant có được áp dụng không?
