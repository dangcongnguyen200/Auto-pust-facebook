-- GĐ2: refresh token hardening (B001/B002)
-- Lưu ý: KHÔNG dùng `token` cho hash — cột `token` giữ nguyên cho các phiên legacy
-- (plaintext hex tạo trước GĐ2). Phiên mới ghi vào jti + tokenHash.
ALTER TABLE
  "refresh_tokens"
ADD
  COLUMN "jti" TEXT;
ALTER TABLE
  "refresh_tokens"
ADD
  COLUMN "tokenHash" TEXT;
ALTER TABLE
  "refresh_tokens"
ALTER COLUMN
  "token"
  DROP NOT NULL;
CREATE UNIQUE INDEX "refresh_tokens_jti_key" ON "refresh_tokens"("jti");
CREATE UNIQUE INDEX "refresh_tokens_tokenHash_key" ON "refresh_tokens"("tokenHash");
CREATE INDEX "refresh_tokens_userId_idx" ON "refresh_tokens"("userId");
CREATE INDEX "refresh_tokens_expiresAt_idx" ON "refresh_tokens"("expiresAt");