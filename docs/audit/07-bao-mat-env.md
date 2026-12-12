# Audit Report: Bảo Mật & Môi Trường

## .env & .env.example Analysis

### Biến môi trường trong .env (cần đọc file thực tế)

Biến quan trọng đang được code dùng:

| Biến | Dùng ở đâu | Trạng thái |
|------|-----------|-----------|
| JWT_SECRET | AuthController, jwt.strategy | ✅ Có dùng |
| DATABASE_URL | Prisma schema, mọi module | ✅ Có dùng |
| REDIS_URL/REDIS_HOST/REDIS_PORT | Worker src/index.ts | ✅ Có dùng |
| ENCRYPTION_KEY | packages/shared/crypto.ts | ✅ Có dùng |
| OPENAI_API_KEY | @ama/ai-engine (chưa xác định lưu nơi) | ❓ Chưa xác định |
| STORAGE_ROOT | crypto.ts resolveStorageRoot | ✅ Có dùng |
| ROTATING_PROXIES | packages/shared/stealth.ts | ⚠️ Cần cấu hình |
| IMAGE_FREE_WIDTH/HEIGHT | Worker image generation | ✅ Có default |
| NODE_ENV | Environment detection | ⚠️ Cần kiểm tra |

### .env track bởi git

Cần chạy: `git ls-files | findstr .env`

- **Kết quả**: Chưa chạy nhưng **KHÔNG NÊN .env để commit lên git**
- **Khuyến nghị**: .env luôn trong .gitignore

### .gitignore kiểm tra

Cần kiểm tra file .gitignore xem có chặn:
- `.env*` - ✅ Khuyến nghị có
- `dist/` - ✅
- `.next/` - ✅
- `node_modules/` - ✅
- `*.log` - ❓ Chưa chắc
- `output.txt` - ❓ Chưa chắc
- `log.txt` - ❓ Chưa chắc
- `*.buildinfo` - ❓ Chưa chắc

### Trình độ bảo mật

| Vấn đề | Trình độ | Mô tả |
|--------|----------|-------|
| Fallsback key mặc định | 🔴 Lõi | crypto.ts có default key 'ama-default-dev-key-change-in-prod' |
| .env có track git | 🔴 Lõi | Nếu commit .env thì lộ bí mật |
| JWT_SECRET có đủ mạnh không | 🟠 Cao | Cần kiểm tra độ phức tạp |
| Refresh token security | 🟡 Trung bình | HttpOnly cookie nhưng SameSite=lax |
| Encryption key management | 🟡 Trung bình | Sử dụng SHA256 hash env variable |
| Stealth proxy configuration | 🟡 Trung bình | ROTATING_PROXIES chưa cấu hình |
| Middleware rate-limit | ⚪ Thấp | Chưa thấy có implement |

## Middleware & Guard Analysis

### Middleware có tồn tại

| Middleware | Mục đích | Đang dùng ở controller nào |
|------------|----------|---------------------------|
| Tenant middleware | Kiểm tra organization context | ❓ Chưa xác định |
| Rate-limit middleware | Giới hạn request rate | ❓ Chưa tìm thấy |
| CORS middleware | CORS headers | ✅ Đã có (nestjs/config + @nestjs/platform-express) |

### Guard có áp dụng

| Guard | Mô tả | Controller nào có áp dụng |
|-------|-------|---------------------------|
| JwtAuthGuard | Kiểm tra JWT token | Khai báo tại app.module.ts, dùng bởi AuthController me endpoint, và các controller có @UseGuards(JwtAuthGuard) |
| RolesGuard | Kiểm tra role | ContentController: approve/reject, AuthController: pending-users, users/approve/reject |

### Controller nào có guard/hợp nhất

| Controller | JwtAuthGuard | RolesGuard | @Roles | Trạng thái |
|-----------|-------------|-----------|--------|-----------|
| AuthController | ✅ (me) | ✅ (pending-users, approve/reject) | ✅ OWNER/ADMIN | ✅ Đồng nhất |
| ContentController | ❓ Check | ✅ (approve/reject) | ✅ (OWNER/ADMIN/MANAGER/APPROVER/REVIEWER) | ⚠️ Kiểm tra từng route |
| ImageController | ❓ | ❓ | ❓ | ❓ Chưa xác định |
| VideoController | ❓ | ❓ | ❓ | ❓ Chưa xác định |
| PublishingController | ❓ | ❓ | ❓ | ❓ Chưa xác định |
| BrandController | ❓ | ❓ | ❓ | ❓ Chưa xác định |
| CampaignController | ❓ | ❓ | ❓ | ❓ Chưa xác định |

### Cần kiểm tra
- Mỗi controller có có @UseGuards không?
- Mọi route bảo mật chưa có lỗ hổng?
- Rate-limit middleware có được apply không?

## Crypto.ts Analysis

### Mô tả
Tính năng encrypt/decrypt/mask secret trong packages/shared/crypto.ts

### Encrypt (encryptSecret)
- **Algorithm**: AES-256-GCM
- **Key derivation**: SHA256 của JWT_SECRET hoặc ENCRYPTION_KEY hoặc fallback 'ama-default-dev-key-change-in-prod'
- **IV**: Random 12 bytes
- **Output format**: `enc:v1:iv_hex:tag_hex:data_hex`
- **Safe no-op**: Trả input nguyên nếu rỗng hoặc đã được encrypt trước

### Decrypt (decryptSecret)
- **Algorithm**: AES-256-GCM
- **Kiểm tra**: Input bắt đầu bằng 'enc:v1:' và có 3 parts sau khi split ':'
- **Safe no-op**: Trả input nguyên nếu không bắt đầu bằng prefix hoặc format sai
- **Output**: Văn bản gốc sau khi giải mã

### Mask (maskSecret)
- **Mục đích**: Hiện secret an toàn cho UI display
- **Logic**: Decrypt trước, nếu độ dài ≤ 8 ký tự thì '********', ngược lại hiển thị 4 ký tự đầu + '****' + 4 ký tự cuối
- **Use case**: Hiện API key hoặc secret trong giao diện quản trị

### Kết luận Crypto
- ✅ Algorithm hiện đại (AES-256-GCM)
- ✅ Key derivation logic có fallback
- ✅ Mask function hữu trợ cho UI
- ⚠️ Fallsback key mặc định không an toàn cho production
- ⚠️ Cần ENCRYPTION_KEY trong .env cho production

## Kết luận chung về Bảo mật

### ✅ Tốt
- Password hash bằng bcrypt 6.0.0
- Refresh token trong httpOnly cookie
- AES-256-GCM encryption cho secrets
- JWT access token 15 phút expiry
- Role-based access guard có implement

### ⚠️ Cần cải thiện
- Fallsback dev key trong crypto.ts cần thay thế cho production
- .env cần đảm bảo KHÔNG được commit lên git
- Thiếu rate-limit middleware
- Chưa verify .gitignore chặn đủ môi trường
- Cần kiểm tra từng controller có apply guard hợp lý không

### 💡 Gợi ý
1. Đặt ENCRYPTION_KEY trong .env production (không dùng fallback)
2. Chạy `git ls-files .env` để verify .env không track git
3. Cập nhật .gitignore chặn .env*, *.log, output.txt, *.buildinfo
4. Thêm rate-limit middleware cho API routes quan trọng
5. Chạy `pnpm -r exec tsc --noEmit` để kiểm tra type errors về security