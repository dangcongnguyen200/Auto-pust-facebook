/**
 * Script: check-media-integrity.js
 * Mục đích: Kiểm tra tính toàn vẹn media trong DB so với file trên disk
 * Chỉ báo cáo, không xoá file nào.
 * Chạy: pnpm -r exec node scripts/check-media-integrity.js
 */

const { PrismaClient } = require('@prisma/client');
const { resolveStorageRoot } = require('@ama/shared');
const fs = require('fs');
const path = require('path');

const prisma = new PrismaClient();

async function checkMediaIntegrity() {
  console.log('=== KIỂM TRA TỨA VỆ MEDIA TRONG DB SOẢN VỚI FILE TRÊN DISK ===\n');

  // Lấy tất cả media assets kèm theo variants
  const assets = await prisma.mediaAsset.findMany({
    include: {
      variants: {
        orderBy: { variantNumber: 'desc' },
      },
    },
  });

  const total = assets.length;
  const result = {
    total: 0,
    ok: 0,
    generating: 0,
    missingFile: 0,
    emptyFile: 0,
    noVariant: 0,
    failed: 0,
    items: [],
  };

  console.log(`Tổng số media asset trong DB: ${total}\n`);

  for (const a of assets) {
    const v = a.variants[0];
    let kind = 'ok';
    let details = '';

    if (a.status === 'GENERATING') {
      kind = 'generating';
      result.generating++;
      details = `Status: GENERATING`;
    } else if (!v) {
      kind = 'no-variant';
      result.noVariant++;
      details = `Không có variant record`;
    } else {
      // Kiểm tra file trên disk
      const storageRoot = resolveStorageRoot();
      const absolutePath = path.resolve(storageRoot, v.storagePath.replace(/^\//, ''));

      try {
        const exists = fs.existsSync(absolutePath);
        
        if (!exists) {
          kind = 'missingFile';
          result.missingFile++;
          details = `File không tồn tại: ${v.storagePath}`;
        } else {
            const stat = fs.statSync(absolutePath);
            if (stat.size === 0) {
              kind = 'emptyFile';
              result.emptyFile++;
              details = `File rỗng (size=0): ${v.storagePath}`;
            } else {
              kind = 'ok';
              result.ok++;
              details = `Tồn tại: ${v.storagePath} (size: ${stat.size} bytes)`;
            }
        }
      } catch (error) {
        kind = 'missingFile';
        result.missingFile++;
        details = `Lỗi kiểm tra file: ${error.message}`;
      }
    }

    // Nếu status là FAILED nhưng file ok, ghi nhận
    if (a.status === 'FAILED' && kind === 'ok') {
      kind = 'failed-but-file-exists';
      result.failed++;
      details += ` (có file nhưng status FAILED)`;
    }

    result.items.push({
      id: a.id,
      type: a.type,
      status: a.status,
      kind,
      storagePath: v?.storagePath,
      fileSize: v?.fileSize,
      details,
    });
  }

  // In kết quả
  console.log('=== KẾT QUẢ ===');
  console.log(`TOTAL: ${result.total}`);
  console.log(`OK: ${result.ok}`);
  console.log(`GENERATING: ${result.generating}`);
  console.log(`MISSING FILE: ${result.missingFile}`);
  console.log(`EMPTY FILE: ${result.emptyFile}`);
  console.log(`NO VARIANT: ${result.noVariant}`);
  console.log(`FAILED: ${result.failed}\n`);

  // In danh sách các vấn đề
  const issues = result.items.filter(i => i.kind !== 'ok');
  if (issues.length > 0) {
    console.log(`\n--- DANH SÁCH VẤN ĐỀ (${issues.length} items) ---`);
    for (const item of issues) {
      console.log(`\nID: ${item.id}`);
      console.log(`Loại: ${item.type}`);
      console.log(`Status DB: ${item.status}`);
      console.log(`Kind: ${item.kind}`);
      console.log(`Details: ${item.details}`);
      console.log(`Storage Path: ${item.storagePath}`);
      if (item.fileSize) {
        console.log(`File Size (variant): ${item.fileSize}`);
      }
    }
  } else {
    console.log('\n✅ Tất cả media assets đều OK - file tồn tại và có dung lượng > 0');
  }

  // Trả về kết quả
  return result;
}

// Chạy script
checkMediaIntegrity()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Lỗi khi chạy script:', err);
    process.exit(1);
  });