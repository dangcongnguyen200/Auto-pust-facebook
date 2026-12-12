/**
 * Anti-Scan / Stealth helpers:
 * - cleanTextForFacebook: làm sạch văn bản tránh bị gắn cờ spam
 * - randomDelay: delay ngẫu nhiên giữa các lần đăng
 * - proxyAgents: proxy xoay vòng cho fetch
 */

const FLAGGED_PATTERNS: { re: RegExp; replace: string; label: string }[] = [
  // Từ khóa gây cờ spam / vi phạm chính sách FB
  { re: /\bmiễn phí 100%\b/gi, replace: "ưu đãi đặc biệt", label: "free-100%" },
  {
    re: /\bgấp gáp\b|\bngay lập tức\b|\bclick ngay\b/gi,
    replace: "xem thêm",
    label: "urgency",
  },
  {
    re: /\bkiếm tiền\b|\blian kết\b|\bđầu tư sinh lời\b/gi,
    replace: "cơ hội nghề nghiệp",
    label: "money",
  },
  {
    re: /\bguaranteed\b|\bno risk\b/gi,
    replace: "cam kết hỗ trợ",
    label: "guarantee",
  },
  {
    re: /\bv[ií]p\b|\bhotline\b\s*[:\-]?\s*\d+/gi,
    replace: "liên hệ",
    label: "contact-bait",
  },
  { re: /\b(thuốt|thuốc) kicked\b/gi, replace: "", label: "banned-substance" },
  { re: /[!]{2,}/g, replace: "!", label: "multi-bang" },
  { re: /\$\$\$/g, replace: "", label: "money-symbols" },
];

export interface CleanResult {
  text: string;
  changed: boolean;
  removed: string[];
}

/** Làm sạch văn bản trước khi đăng lên Facebook */
export function cleanTextForFacebook(raw: string): CleanResult {
  let text = raw;
  const removed: string[] = [];
  for (const p of FLAGGED_PATTERNS) {
    if (p.re.test(text)) {
      text = text.replace(p.re, p.replace);
      removed.push(p.label);
    }
  }
  // Chuẩn hóa khoảng trắng & dòng trống liên tiếp
  text = text
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { text, changed: text !== raw.trim(), removed };
}

/** Random delay để hành vi giống người thật (mặc định 3–12s) */
export function randomDelay(minMs = 3000, maxMs = 12000): Promise<void> {
  const ms = Math.floor(Math.random() * (maxMs - minMs)) + minMs;
  return new Promise((r) => setTimeout(r, ms));
}

/** Proxy xoay vòng: đọc danh sách từ env ROTATING_PROXIES (phân tách dấu phẩy) */
export function getRotatingProxies(): string[] {
  return ((process.env as Record<string, string | undefined>)["ROTATING_PROXIES"] ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Chọn 1 proxy ngẫu nhiên (null nếu không cấu hình) */
export function pickProxy(): string | null {
  const proxies = getRotatingProxies();
  if (proxies.length === 0) return null;
  return proxies[Math.floor(Math.random() * proxies.length)];
}
