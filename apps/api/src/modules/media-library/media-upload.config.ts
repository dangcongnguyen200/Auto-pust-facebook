import { memoryStorage } from "multer";
import * as path from "path";

export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
];

export const ALLOWED_VIDEO_TYPES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
];

export const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10MB
export const MAX_VIDEO_SIZE = 200 * 1024 * 1024; // 200MB

function sanitizeFilename(originalname: string): string {
  // Keep only safe characters: alphanumeric, dot, underscore, hyphen
  const sanitized = originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
  // Prevent path traversal: remove any leading dots or slashes
  return sanitized.replace(/^\.+/, "").replace(/^\/+/, "");
}

export const multerOptions = {
  // Service đọc file.buffer (giống image upload) nên phải dùng memoryStorage;
  // diskStorage chỉ cho file.path, buffer undefined -> 500 khi save.
  storage: memoryStorage(),
  fileFilter: (req, file, cb) => {
    const mime = file.mimetype.toLowerCase();
    const isImage = ALLOWED_IMAGE_TYPES.includes(mime);
    const isVideo = ALLOWED_VIDEO_TYPES.includes(mime);

    if (!isImage && !isVideo) {
      cb(
        new Error(
          `Loại file không được hỗ trợ: ${file.mimetype}. Chỉ chấp nhận hình ảnh (jpeg, png, webp, gif) và video (mp4, webm, quicktime).`,
        ),
        false,
      );
      return;
    }
    cb(null, true);
  },
  limits: {
    fileSize: MAX_VIDEO_SIZE,
  },
} as const;

export function validateFileSecurity(
  file: { originalname: string; mimetype: string; size: number },
  expectedType: "image" | "video",
): void {
  const mime = file.mimetype.toLowerCase();

  // Defense in depth: re-validate mimetype
  const allowedTypes =
    expectedType === "image" ? ALLOWED_IMAGE_TYPES : ALLOWED_VIDEO_TYPES;
  if (!allowedTypes.includes(mime)) {
    throw new Error(
      `Loại file không hợp lệ: ${file.mimetype}. Dự kiến: ${expectedType}.`,
    );
  }

  // Validate size
  const maxSize =
    expectedType === "image" ? MAX_IMAGE_SIZE : MAX_VIDEO_SIZE;
  if (file.size > maxSize) {
    throw new Error(
      `File quá lớn (${Math.round(file.size / 1024 / 1024)}MB). Tối đa ${Math.round(maxSize / 1024 / 1024)}MB.`,
    );
  }

  // Sanitize filename - reject dangerous patterns
  const sanitized = sanitizeFilename(file.originalname);
  if (sanitized !== file.originalname && file.originalname.includes("..")) {
    throw new Error("Tên file chứa ký tự đường dẫn không an toàn (path traversal).");
  }

  // Check for double extensions or executable patterns
  const lowerName = sanitized.toLowerCase();
  const dangerousExts = [
    ".exe", ".bat", ".cmd", ".com", ".ps1", ".sh", ".js", ".vbs", ".scr",
    ".php", ".asp", ".aspx", ".jsp", ".py", ".rb", ".pl",
  ];
  if (dangerousExts.some((ext) => lowerName.endsWith(ext))) {
    throw new Error(`Không cho phép upload file thực thi: ${file.originalname}`);
  }
}

export function validatePathSafety(
  storageDir: string,
  finalPath: string,
): void {
  const resolvedDir = path.resolve(storageDir);
  const resolvedFinal = path.resolve(finalPath);

  if (!resolvedFinal.startsWith(resolvedDir + path.sep) && resolvedFinal !== resolvedDir) {
    throw new Error("Invalid path: file path escapes storage directory");
  }
}