import { diskStorage } from "multer";
import * as crypto from "crypto";
import * as path from "path";
import * as fs from "fs";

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

const STORAGE_ROOT = process.env["STORAGE_ROOT"] ?? "./storage";
const IMAGES_DIR = path.join(STORAGE_ROOT, "images");
const VIDEOS_DIR = path.join(STORAGE_ROOT, "videos");

// Ensure directories exist
fs.mkdirSync(IMAGES_DIR, { recursive: true });
fs.mkdirSync(VIDEOS_DIR, { recursive: true });

function sanitizeFilename(originalname: string): string {
  // Keep only safe characters: alphanumeric, dot, underscore, hyphen
  const sanitized = originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
  // Prevent path traversal: remove any leading dots or slashes
  return sanitized.replace(/^\.+/, "").replace(/^\/+/, "");
}

function getExtensionFromMimetype(mimetype: string): string {
  const extMap: Record<string, string> = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "video/mp4": ".mp4",
    "video/webm": ".webm",
    "video/quicktime": ".mov",
  };
  return extMap[mimetype] ?? ".bin";
}

export const multerOptions = {
  storage: diskStorage({
    destination: (req, file, cb) => {
      const mime = file.mimetype.toLowerCase();
      if (mime.startsWith("image/")) {
        cb(null, IMAGES_DIR);
      } else if (mime.startsWith("video/")) {
        cb(null, VIDEOS_DIR);
      } else {
        cb(null, path.join(STORAGE_ROOT, "content"));
      }
    },
    filename: (req, file, cb) => {
      const ext = getExtensionFromMimetype(file.mimetype);
      const randomName = `${crypto.randomUUID()}${ext}`;
      cb(null, randomName);
    },
  }),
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