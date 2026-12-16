/**
 * Chọn chủ đề + dựng prompt tự động cho Creative Pipeline.
 * Dùng chung giữa API (chạy ngay) và worker (lịch tự động) để
 * Content Studio tự viết bài mà không cần người dùng nhập từng bài.
 */

export interface AutoTopicBrand {
  name?: string | null;
  description?: string | null;
  industry?: string | null;
  targetAudience?: string | null;
  hashtagRules?: string | null;
  ctaRules?: string | null;
  guidelines?: string | null;
  voiceConfig?: unknown;
}

export interface AutoTopicResult {
  topic: string;
  angle: string;
  title: string;
  prompt: string;
  imagePrompt: string;
  source: 'provided' | 'brand-topics' | 'topic-pool' | 'brand-profile' | 'default';
}

const ANGLES = [
  'lợi ích thực tế cho khách hàng',
  'câu chuyện / trải nghiệm thực tế',
  'giải đáp thắc mắc thường gặp',
  'mẹo hữu ích dễ áp dụng ngay',
  'so sánh trước - sau khi sử dụng',
  'hậu trường / quy trình làm việc',
  'ưu đãi và lời mời trải nghiệm nhẹ nhàng',
];

const DEFAULT_TOPICS = [
  'Giới thiệu giá trị cốt lõi của thương hiệu',
  'Chia sẻ một mẹo hữu ích cho khách hàng',
  'Câu chuyện khách hàng và kết quả thực tế',
  'Giải đáp câu hỏi khách hàng hay hỏi nhất',
  'Hậu trường một ngày làm việc của đội ngũ',
  'Ưu đãi / chương trình đang diễn ra',
  'Xu hướng mới trong ngành và cách thương hiệu áp dụng',
];

function voiceTopics(voiceConfig: unknown): string[] {
  if (!voiceConfig || typeof voiceConfig !== 'object') return [];
  const raw = (voiceConfig as Record<string, unknown>)['topics'];
  if (!Array.isArray(raw)) return [];
  return raw.filter((t): t is string => typeof t === 'string' && t.trim().length > 0);
}

function voiceTone(voiceConfig: unknown): string | undefined {
  if (!voiceConfig || typeof voiceConfig !== 'object') return undefined;
  const tone = (voiceConfig as Record<string, unknown>)['tone'];
  return typeof tone === 'string' && tone.trim() ? tone.trim() : undefined;
}

/**
 * Chọn chủ đề tự động, tránh trùng với các tiêu đề gần đây.
 * Thứ tự ưu tiên: chủ đề được chỉ định > topicPool truyền vào >
 * voiceConfig.topics của brand > hồ sơ brand (industry/description) > mặc định.
 */
export function pickAutoTopic(params: {
  brand?: AutoTopicBrand | null;
  topic?: string;
  topicPool?: string[];
  recentTitles?: string[];
  seed?: number;
}): AutoTopicResult {
  const brand = params.brand ?? {};
  const recent = (params.recentTitles ?? []).map((t) => t.toLowerCase());
  const seed =
    params.seed ??
    Math.floor(Date.now() / 86_400_000) + recent.length;

  let topic: string | undefined;
  let source: AutoTopicResult['source'] = 'default';

  if (params.topic?.trim()) {
    topic = params.topic.trim();
    source = 'provided';
  } else {
    const pool = (params.topicPool ?? []).filter((t) => t?.trim());
    const brandTopics = voiceTopics(brand.voiceConfig);
    const candidates: { list: string[]; source: AutoTopicResult['source'] }[] = [
      { list: pool, source: 'topic-pool' },
      { list: brandTopics, source: 'brand-topics' },
    ];
    for (const cand of candidates) {
      if (cand.list.length === 0) continue;
      const fresh = cand.list.filter(
        (t) => !recent.some((r) => r.includes(t.trim().toLowerCase().slice(0, 24))),
      );
      const list = fresh.length > 0 ? fresh : cand.list;
      topic = list[Math.abs(seed) % list.length].trim();
      source = cand.source;
      break;
    }
    if (!topic && (brand.industry?.trim() || brand.description?.trim())) {
      const base = (brand.industry?.trim() || brand.description?.trim()) as string;
      topic = `${brand.name?.trim() ? `${brand.name.trim()} — ` : ''}${base}`;
      source = 'brand-profile';
    }
    if (!topic) {
      topic = DEFAULT_TOPICS[Math.abs(seed) % DEFAULT_TOPICS.length];
      source = 'default';
    }
  }

  const angle = ANGLES[Math.abs(seed) % ANGLES.length];
  const tone = voiceTone(brand.voiceConfig);
  const title = topic.length > 90 ? `${topic.slice(0, 87)}...` : topic;

  const promptLines = [
    `Viết một bài đăng Facebook hoàn chỉnh về chủ đề: ${topic}.`,
    `Góc tiếp cận: ${angle}.`,
    brand.name?.trim() ? `Thương hiệu: ${brand.name.trim()}.` : '',
    brand.description?.trim() ? `Giới thiệu thương hiệu: ${brand.description.trim()}` : '',
    brand.targetAudience?.trim()
      ? `Khách hàng mục tiêu: ${brand.targetAudience.trim()}`
      : '',
    tone ? `Giọng văn: ${tone}.` : 'Giọng văn: thân thiện, tự nhiên, dễ đọc.',
    brand.guidelines?.trim() ? `Quy tắc nội dung: ${brand.guidelines.trim()}` : '',
    brand.ctaRules?.trim()
      ? `CTA theo quy tắc: ${brand.ctaRules.trim()}`
      : 'Kết bài bằng một CTA nhẹ nhàng, rõ ràng.',
    brand.hashtagRules?.trim()
      ? `Hashtag theo quy tắc: ${brand.hashtagRules.trim()}`
      : 'Thêm 5-8 hashtag phù hợp ở cuối bài.',
    'Cấu trúc: hook 2 dòng đầu, nội dung chính ngắn gọn có xuống dòng, CTA, hashtag. Không bịa số liệu, giá bán hay cam kết không có căn cứ.',
  ].filter(Boolean);

  const imagePrompt = [
    `Ảnh minh họa bài đăng Facebook về: ${topic}.`,
    brand.industry?.trim() ? `Ngành: ${brand.industry.trim()}.` : '',
    'Phong cách sáng, rõ chủ thể, bố cục dọc phù hợp mạng xã hội, không chữ, không logo giả.',
  ]
    .filter(Boolean)
    .join(' ');

  return {
    topic,
    angle,
    title,
    prompt: promptLines.join('\n'),
    imagePrompt,
    source,
  };
}
