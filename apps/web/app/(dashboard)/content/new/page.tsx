"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { useCreateContent, useGenerateContent } from "@/hooks/useContent";
import { apiClient } from "@/lib/api-client";
import { useToast } from "@/components/ToastProvider";
import PageHeader from "@/components/PageHeader";

const PROMPT_TEMPLATES = [
  {
    label: "🎯 Giới thiệu sản phẩm",
    template:
      "Viết bài giới thiệu sản phẩm [tên sản phẩm] dành cho [đối tượng khách hàng]. Nhấn mạnh 3 lợi ích chính, kết thúc bằng call-to-action mềm mỏng.",
  },
  {
    label: "📢 Khuyến mãi",
    template:
      "Viết bài thông báo chương trình khuyến mãi [chi tiết ưu đãi] kéo dài đến [ngày]. Giọng văn hào hứng nhưng tuân thủ chính sách quảng cáo Facebook.",
  },
  {
    label: "💡 Giáo dục khách hàng",
    template:
      "Viết bài chia sẻ 5 mẹo hữu ích về [chủ đề] dành cho [đối tượng]. Giọng văn chuyên gia dễ hiểu, có ví dụ thực tế.",
  },
  {
    label: "🏠 Nhà trọ / BĐS",
    template:
      "Viết bài giới thiệu [loại hình thuê] tại [khu vực]. Mô tả vị trí, tiện ích, giá cả minh bạch và đối tượng phù hợp.",
  },
];

const WRITING_STYLES = [
  "Chuyên gia",
  "Tư vấn",
  "Bán hàng tự nhiên",
  "Thân thiện",
  "Kể chuyện (Storytelling)",
  "Chia sẻ kinh nghiệm",
  "Ngắn gọn",
  "Chuyên nghiệp",
  "Cao cấp",
  "Hài hước",
  "Đánh giá sản phẩm",
  "Giải đáp thắc mắc",
];

const CONTENT_TYPES = [
  { key: "post", label: "Bài viết Facebook" },
  { key: "sales", label: "Bài bán hàng" },
  { key: "ads", label: "Nội dung quảng cáo" },
  { key: "educational", label: "Bài giáo dục / Chia sẻ" },
  { key: "story", label: "Storytelling" },
];

export default function CreateContentPage() {
  const { toast } = useToast();
  const router = useRouter();
  const [form, setForm] = useState({
    title: "",
    prompt: "",
    brandId: "",
    campaignId: "",
    contentType: "post",
    hashtags: "",
    cta: "",
    variantsCount: 3,
    temperature: 0.7,
    tone: "Chuyên gia",
  });

  const brands = useQuery({
    queryKey: ["brands"],
    queryFn: () => apiClient.get<{ id: string; name: string }[]>("/brands"),
  });
  const campaigns = useQuery({
    queryKey: ["campaigns"],
    queryFn: () => apiClient.get<{ id: string; name: string }[]>("/campaigns"),
  });

  const { mutateAsync: createContent, isPending: isCreating } =
    useCreateContent();
  const { mutateAsync: generateContent, isPending: isGenerating } =
    useGenerateContent();

  const buildPrompt = () =>
    [
      form.prompt.trim(),
      `Phong cách viết: ${form.tone}.`,
      form.cta ? `CTA mong muốn: ${form.cta}.` : "",
      form.hashtags ? `Hashtags gợi ý: ${form.hashtags}.` : "",
    ]
      .filter(Boolean)
      .join("\n");

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await createContent({
        title: form.title,
        prompt: buildPrompt(),
        brandId: form.brandId || undefined,
        campaignId: form.campaignId || undefined,
        contentType: form.contentType,
        hashtags: form.hashtags || undefined,
        cta: form.cta || undefined,
      });
      toast("Đã tạo bản nháp", "success");
      router.push(`/content/${created.id}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Tạo thất bại", "error");
    }
  };

  const handleGenerate = async () => {
    if (!form.title.trim() || !form.prompt.trim()) {
      toast("Vui lòng nhập Title và Prompt", "warning");
      return;
    }
    try {
      const created = await createContent({
        title: form.title,
        prompt: buildPrompt(),
        brandId: form.brandId || undefined,
        campaignId: form.campaignId || undefined,
        contentType: form.contentType,
        hashtags: form.hashtags || undefined,
        cta: form.cta || undefined,
      });
      await generateContent({
        contentId: created.id,
        variantsCount: Number(form.variantsCount),
        temperature: Number(form.temperature),
        style: form.tone,
      });
      toast("Đã đưa vào hàng đợi AI", "success");
      router.push(`/content/${created.id}`);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Generate thất bại", "error");
    }
  };

  const inputCls =
    "w-full px-3 py-2 border border-[var(--border)] rounded-xl text-sm focus:border-[var(--primary-400)]";

  return (
    <div>
      <PageHeader
        title="Tạo bài viết mới"
        description="Gắn thương hiệu, chiến dịch, phong cách viết và sinh nhiều biến thể bằng AI"
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleCreate}
          className="lg:col-span-7 space-y-4 surface-card p-6"
        >
          <div>
            <label className="block text-sm font-medium text-[var(--text-2)] mb-1">
              Tiêu đề bài viết *
            </label>
            <input
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              className={inputCls}
              placeholder="VD: Giới thiệu sản phẩm mới tháng 12"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-2)] mb-1">
                Thương hiệu (Brand Context)
              </label>
              <select
                value={form.brandId}
                onChange={(e) =>
                  setForm((p) => ({ ...p, brandId: e.target.value }))
                }
                className={inputCls}
              >
                <option value="">— Mặc định —</option>
                {(brands.data ?? []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-2)] mb-1">
                Chiến dịch
              </label>
              <select
                value={form.campaignId}
                onChange={(e) =>
                  setForm((p) => ({ ...p, campaignId: e.target.value }))
                }
                className={inputCls}
              >
                <option value="">— Không gắn —</option>
                {(campaigns.data ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-2)] mb-1">
                Loại nội dung
              </label>
              <select
                value={form.contentType}
                onChange={(e) =>
                  setForm((p) => ({ ...p, contentType: e.target.value }))
                }
                className={inputCls}
              >
                {CONTENT_TYPES.map((ct) => (
                  <option key={ct.key} value={ct.key}>
                    {ct.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--text-2)] mb-1">
              Prompt / Mô tả nội dung *
            </label>
            <textarea
              rows={5}
              value={form.prompt}
              onChange={(e) =>
                setForm((p) => ({ ...p, prompt: e.target.value }))
              }
              className={`${inputCls} resize-none`}
              placeholder="Mô tả chủ đề, sản phẩm, điểm nhấn, đối tượng đọc…"
              required
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {PROMPT_TEMPLATES.map((t) => (
                <button
                  key={t.label}
                  type="button"
                  onClick={() =>
                    setForm((p) => ({ ...p, prompt: t.template }))
                  }
                  className="px-2.5 h-7 rounded-lg border border-[var(--border)] text-xs hover:bg-[var(--surface-3)] transition"
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-2)] mb-1">
                Phong cách viết
              </label>
              <select
                value={form.tone}
                onChange={(e) =>
                  setForm((p) => ({ ...p, tone: e.target.value }))
                }
                className={inputCls}
              >
                {WRITING_STYLES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-2)] mb-1">
                Số biến thể AI (1–10)
              </label>
              <input
                type="number"
                value={form.variantsCount}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    variantsCount: Number(e.target.value),
                  }))
                }
                min={1}
                max={10}
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-2)] mb-1">
                CTA (tùy chọn)
              </label>
              <input
                value={form.cta}
                onChange={(e) => setForm((p) => ({ ...p, cta: e.target.value }))}
                placeholder="VD: Nhắn tin để được tư vấn"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-2)] mb-1">
                Hashtags (tùy chọn)
              </label>
              <input
                value={form.hashtags}
                onChange={(e) =>
                  setForm((p) => ({ ...p, hashtags: e.target.value }))
                }
                placeholder="#marketing #sanpham"
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--text-2)] mb-1">
              Temperature: {form.temperature}
            </label>
            <input
              type="range"
              min={0}
              max={1}
              step={0.1}
              value={form.temperature}
              onChange={(e) =>
                setForm((p) => ({ ...p, temperature: Number(e.target.value) }))
              }
              className="w-full"
            />
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              disabled={isCreating}
              className="flex-1 h-10 rounded-xl border border-[var(--border)] hover:bg-[var(--surface-3)] text-sm font-medium"
            >
              {isCreating ? "Đang lưu…" : "📝 Lưu Draft"}
            </button>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={isGenerating || isCreating}
              className="flex-1 h-10 btn-primary text-sm"
            >
              {isGenerating ? "Đang generate…" : "✨ Tạo & Generate AI"}
            </button>
          </div>
        </form>

        <div className="lg:col-span-5 space-y-4">
          <div className="surface-card p-6 space-y-3">
            <h3 className="font-semibold text-[var(--text-1)]">
              Quy trình Content Studio 6.0
            </h3>
            <ol className="text-sm text-[var(--text-2)] space-y-2 list-decimal list-inside">
              <li>Chọn Brand &amp; Chiến dịch để AI tự động dùng Brand Voice</li>
              <li>Tạo nhiều biến thể theo các khung AIDA / PAS / Storytelling</li>
              <li>Chỉnh sửa, rút gọn/mở rộng, tạo Hashtags &amp; CTA bằng AI</li>
              <li>Đính kèm ảnh/video trực tiếp từ Media Library</li>
              <li>Kiểm tra chất lượng &amp; Gửi duyệt → Lên lịch đăng Facebook</li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}
