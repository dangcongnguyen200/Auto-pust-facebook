"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import {
  useContentDetail,
  useApproveContent,
  useGenerateContent,
  useUpdateContent,
  useSelectVariant,
  useRestoreVersion,
  type ContentVersion,
  type ContentVariant,
} from "@/hooks/useContent";
import { useMediaList, mediaUrl } from "@/hooks/useMedia";
import { apiClient } from "@/lib/api-client";
import { useToast } from "@/components/ToastProvider";
import PageHeader from "@/components/PageHeader";
import { StatusBadge, Tabs } from "@/components/ui";

const TABS = [
  { key: "editor", label: "Editor & AI" },
  { key: "media", label: "Media đính kèm" },
  { key: "versions", label: "Versions" },
  { key: "variants", label: "Variants" },
  { key: "quality", label: "Quality & Duyệt" },
];

const AI_ACTIONS = [
  { mode: "rewrite", label: "✨ Viết lại mượt hơn" },
  { mode: "shorten", label: "✂️ Rút gọn" },
  { mode: "expand", label: "📖 Mở rộng" },
  { mode: "sales", label: "🛒 Giọng bán hàng" },
  { mode: "storytelling", label: "🎭 Kể chuyện" },
  { mode: "ads", label: "📣 Quảng cáo FB" },
  { mode: "hashtags", label: "#️⃣ Tạo Hashtags" },
  { mode: "cta", label: "🎯 Gợi ý CTA" },
];

export default function ContentDetailPage({
  params,
}: {
  params: { id: string };
}) {
  const { id } = params;
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data, isLoading, isError } = useContentDetail(id);
  const approve = useApproveContent();
  const generate = useGenerateContent();
  const update = useUpdateContent();
  const selectVariant = useSelectVariant(id);
  const restoreVersion = useRestoreVersion(id);
  const libraryMedia = useMediaList({ page: 1, limit: 30 });

  const [tab, setTab] = useState("editor");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [hashtags, setHashtags] = useState("");
  const [cta, setCta] = useState("");
  const [saving, setSaving] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [showMediaPicker, setShowMediaPicker] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const c = data ?? null;
  const currentBody =
    c?.versions?.find((v) => v.id === c.currentVersionId)?.body ?? "";

  useEffect(() => {
    if (c) {
      setTitle(c.title);
      setBody(currentBody);
      setHashtags(c.hashtags ?? "");
      setCta(c.cta ?? "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c?.id, c?.currentVersionId, c?.hashtags, c?.cta]);

  useEffect(() => {
    if (!c || body === currentBody || !body) return;
    setSaving(true);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      try {
        await update.mutateAsync({ id, body });
      } finally {
        setSaving(false);
      }
    }, 2000);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [body]);

  const runAiTransform = async (mode: string) => {
    setAiBusy(true);
    try {
      const res = await apiClient.post<{ mode: string; output: string }>(
        `/content/${id}/ai-transform`,
        { mode, text: body },
      );
      if (mode === "hashtags") setHashtags(res.output);
      else if (mode === "cta") setCta(res.output);
      else setBody(res.output);
      toast(`Đã áp dụng AI (${mode})`, "success");
      qc.invalidateQueries({ queryKey: ["content", id] });
    } catch (err) {
      toast(err instanceof Error ? err.message : "AI xử lý thất bại", "error");
    } finally {
      setAiBusy(false);
    }
  };

  const runQualityCheck = async () => {
    try {
      await apiClient.post("/quality/checks", { contentId: id });
      toast("Đã chạy kiểm tra chất lượng", "success");
      qc.invalidateQueries({ queryKey: ["content", id] });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Lỗi kiểm tra", "error");
    }
  };

  const submitForApproval = async () => {
    try {
      await apiClient.post(`/content/${id}/submit-approval`, {});
      toast("Đã gửi bài viết chờ phê duyệt", "success");
      qc.invalidateQueries({ queryKey: ["content", id] });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Lỗi gửi duyệt", "error");
    }
  };

  const attachMedia = async (mediaAssetId: string) => {
    try {
      await apiClient.post(`/content/${id}/media`, { mediaAssetId });
      toast("Đã đính kèm media vào bài viết", "success");
      setShowMediaPicker(false);
      qc.invalidateQueries({ queryKey: ["content", id] });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Đính kèm thất bại", "error");
    }
  };

  const detachMedia = async (mediaAssetId: string) => {
    try {
      await apiClient.delete(`/content/${id}/media/${mediaAssetId}`);
      toast("Đã gỡ media", "info");
      qc.invalidateQueries({ queryKey: ["content", id] });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Gỡ media thất bại", "error");
    }
  };

  if (isLoading) return <div className="p-4">Đang tải…</div>;
  if (isError)
    return (
      <div className="p-4 text-[var(--danger-500)]">Lỗi khi tải bài viết.</div>
    );
  if (!c) return <div className="p-4">Không tìm thấy bài viết.</div>;

  return (
    <div>
      <PageHeader
        title={c.title}
        description={`Prompt: ${c.prompt?.slice(0, 120) ?? "—"}`}
        actions={[
          {
            label: generate.isPending ? "Đang generate…" : "↻ Regenerate AI",
            onClick: () =>
              generate.mutate(
                { contentId: c.id },
                { onSuccess: () => toast("Đã đưa vào hàng đợi AI", "info") },
              ),
          },
          {
            label: "📤 Gửi duyệt",
            onClick: submitForApproval,
          },
          {
            label: approve.isPending ? "Đang duyệt…" : "✅ Duyệt bài",
            onClick: () =>
              approve.mutate(c.id, {
                onSuccess: () => toast("Đã duyệt bài viết", "success"),
              }),
            variant: "primary",
          },
        ]}
      />

      <div className="flex flex-wrap items-center gap-3 mb-4">
        <StatusBadge status={c.status} />
        {c.brand && (
          <span className="text-xs px-2.5 py-1 rounded-full bg-[var(--surface-3)] text-[var(--text-2)]">
            🏷️ {c.brand.name}
          </span>
        )}
        {c.campaign && (
          <span className="text-xs px-2.5 py-1 rounded-full bg-[var(--surface-3)] text-[var(--text-2)]">
            🎯 {c.campaign.name}
          </span>
        )}
        {saving && (
          <span className="text-xs text-[var(--text-3)]">
            Đang lưu tự động…
          </span>
        )}
        {c.rejectedReason && (
          <span className="text-xs text-[var(--danger-500)]">
            Lý do từ chối: {c.rejectedReason}
          </span>
        )}
      </div>

      <Tabs tabs={TABS} active={tab} onChange={setTab} />

      {/* EDITOR TAB */}
      {tab === "editor" && (
        <div className="space-y-4">
          {/* AI Assistant Toolbar */}
          <div className="surface-card p-3 flex flex-wrap gap-2 items-center">
            <span className="text-xs font-semibold text-[var(--text-2)] mr-1">
              AI Tools:
            </span>
            {AI_ACTIONS.map((a) => (
              <button
                key={a.mode}
                type="button"
                disabled={aiBusy}
                onClick={() => runAiTransform(a.mode)}
                className="px-3 h-8 rounded-lg border border-[var(--border)] text-xs hover:bg-[var(--surface-3)] disabled:opacity-50"
              >
                {a.label}
              </button>
            ))}
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--text-2)] mb-1">
              Tiêu đề
            </label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => title !== c.title && update.mutate({ id, title })}
              className="w-full h-10 px-3 rounded-lg border border-[var(--border)] text-sm"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-sm font-medium text-[var(--text-2)]">
                Nội dung chính
              </label>
              <span className="text-xs text-[var(--text-3)]">
                {body.length} ký tự
              </span>
            </div>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={14}
              placeholder="Nội dung sẽ xuất hiện ở đây sau khi generate…"
              className="w-full p-3 rounded-lg border border-[var(--border)] text-sm resize-y"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[var(--text-2)] mb-1">
                Call-to-Action (CTA)
              </label>
              <input
                value={cta}
                onChange={(e) => setCta(e.target.value)}
                onBlur={() => update.mutate({ id, cta })}
                className="w-full h-10 px-3 rounded-lg border border-[var(--border)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--text-2)] mb-1">
                Hashtags
              </label>
              <input
                value={hashtags}
                onChange={(e) => setHashtags(e.target.value)}
                onBlur={() => update.mutate({ id, hashtags })}
                className="w-full h-10 px-3 rounded-lg border border-[var(--border)] text-sm"
              />
            </div>
          </div>
        </div>
      )}

      {/* MEDIA ATTACHMENT TAB */}
      {tab === "media" && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-sm text-[var(--text-2)]">
              Media đính kèm sẽ tự động được đăng cùng bài viết lên Facebook.
            </p>
            <button
              type="button"
              onClick={() => setShowMediaPicker(true)}
              className="btn-primary px-4 h-9 text-xs"
            >
              + Chọn từ Media Library
            </button>
          </div>
          {(c.mediaUsages?.length ?? 0) === 0 ? (
            <div className="surface-card p-8 text-center text-sm text-[var(--text-3)]">
              Chưa có ảnh hoặc video đính kèm.
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {c.mediaUsages!.map((u) => {
                const v = u.mediaAsset.variants?.[0];
                const url = v ? `/api/static/${v.storagePath}` : undefined;
                return (
                  <div key={u.id} className="surface-card overflow-hidden relative">
                    <div className="h-36 bg-[var(--surface-3)] grid place-items-center">
                      {url && u.mediaAsset.type === "IMAGE" ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={url}
                          alt=""
                          className="h-36 w-full object-cover"
                        />
                      ) : url && u.mediaAsset.type === "VIDEO" ? (
                        <video src={url} controls className="h-36 w-full object-cover" />
                      ) : (
                        <span className="text-3xl">🖼️</span>
                      )}
                    </div>
                    <div className="p-2 flex items-center justify-between gap-2">
                      <span className="text-xs truncate">
                        {v?.fileName ?? u.mediaAsset.id.slice(0, 8)}
                      </span>
                      <button
                        type="button"
                        onClick={() => detachMedia(u.mediaAsset.id)}
                        className="text-xs text-[var(--danger-500)]"
                      >
                        Gỡ
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VERSIONS TAB */}
      {tab === "versions" && (
        <div className="space-y-2">
          {c.versions?.length ? (
            c.versions.map((v: ContentVersion) => (
              <div key={v.id} className="surface-card p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-medium text-sm">
                    v{v.versionNumber}
                    {v.id === c.currentVersionId && (
                      <span className="ml-2 text-xs text-[var(--primary-600)]">
                        ← hiện tại
                      </span>
                    )}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-[var(--text-3)]">
                      {v.aiProvider}/{v.aiModel}
                    </span>
                    <button
                      type="button"
                      onClick={() => restoreVersion.mutate(v.id)}
                      className="text-xs px-2 h-7 rounded-md surface-card hover:bg-[var(--surface-3)]"
                    >
                      Khôi phục
                    </button>
                  </div>
                </div>
                <p className="text-sm text-[var(--text-2)] whitespace-pre-wrap line-clamp-4">
                  {v.body.slice(0, 350)}
                </p>
              </div>
            ))
          ) : (
            <p className="text-sm text-[var(--text-2)]">Chưa có version nào.</p>
          )}
        </div>
      )}

      {/* VARIANTS TAB */}
      {tab === "variants" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {c.variants?.length ? (
            c.variants.map((v: ContentVariant) => (
              <div key={v.id} className="surface-card p-4">
                <div className="flex items-center justify-between mb-2">
                  <strong className="text-sm">Variant {v.variantNumber}</strong>
                  <span className="text-xs text-[var(--text-3)]">
                    {v.strategy}
                  </span>
                </div>
                <p className="text-sm text-[var(--text-2)] whitespace-pre-wrap">
                  {v.body.slice(0, 350)}
                </p>
                <button
                  type="button"
                  onClick={() => selectVariant.mutate(v.id)}
                  className="mt-3 text-xs px-3 h-8 rounded-lg bg-[var(--primary-500)] text-white font-medium"
                >
                  Dùng variant này
                </button>
              </div>
            ))
          ) : (
            <p className="text-sm text-[var(--text-2)]">Chưa có variant nào.</p>
          )}
        </div>
      )}

      {/* QUALITY TAB */}
      {tab === "quality" && (
        <div className="space-y-4">
          <div className="surface-card p-5 flex items-center justify-between">
            <div>
              <h3 className="font-semibold text-sm">Kiểm tra chất lượng nội dung</h3>
              <p className="text-xs text-[var(--text-3)]">
                Kiểm tra độ dài, liên kết, từ khóa nhạy cảm và hashtag.
              </p>
            </div>
            <button
              type="button"
              onClick={runQualityCheck}
              className="btn-primary px-4 h-9 text-xs"
            >
              🔍 Chạy Quality Check
            </button>
          </div>
          {(c.qualityChecks ?? []).map((qcItem) => (
            <div key={qcItem.id} className="surface-card p-4 space-y-2">
              <div className="flex items-center justify-between">
                <StatusBadge status={qcItem.status} />
                <span className="text-sm font-semibold">
                  Điểm: {qcItem.score ?? "—"}/100
                </span>
              </div>
              {qcItem.issues && qcItem.issues.length > 0 && (
                <ul className="space-y-1 text-xs">
                  {qcItem.issues.map((iss) => (
                    <li
                      key={iss.id}
                      className="p-2 rounded bg-[var(--surface-3)] text-[var(--text-2)]"
                    >
                      <b className="mr-1">[{iss.severity}]</b>
                      {iss.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
          <Link
            href="/approvals"
            className="inline-block text-sm text-[var(--primary-600)] hover:underline"
          >
            Mở Trung tâm Phê duyệt →
          </Link>
        </div>
      )}

      {/* MEDIA PICKER MODAL */}
      {showMediaPicker && (
        <div
          className="fixed inset-0 z-50 bg-black/70 grid place-items-center p-4"
          onClick={() => setShowMediaPicker(false)}
        >
          <div
            className="glass-strong rounded-2xl p-6 w-full max-w-2xl max-h-[80vh] overflow-y-auto space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Chọn Media đính kèm</h3>
              <button
                type="button"
                onClick={() => setShowMediaPicker(false)}
                className="text-lg"
              >
                ✕
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {(libraryMedia.data?.items ?? [])
                .filter((m) => m.status === "GENERATED")
                .map((m) => {
                  const v = m.variants?.[0];
                  const url = mediaUrl(v);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => attachMedia(m.id)}
                      className="surface-card overflow-hidden text-left hover:border-[var(--primary-500)] transition"
                    >
                      <div className="h-28 bg-[var(--surface-3)] grid place-items-center">
                        {url && m.type === "IMAGE" ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={url}
                            alt=""
                            className="h-28 w-full object-cover"
                          />
                        ) : (
                          <span className="text-2xl">🎬</span>
                        )}
                      </div>
                      <p className="p-2 text-xs truncate">
                        {v?.fileName ?? m.prompt ?? m.id.slice(0, 8)}
                      </p>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
