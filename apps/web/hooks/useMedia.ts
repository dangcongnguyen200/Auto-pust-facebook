"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { useToast } from "@/components/ToastProvider";

function errMsg(err: unknown, fallback: string) {
  return err instanceof Error && err.message ? err.message : fallback;
}

/** Chuẩn hóa đường dẫn file trong storage thành URL do API server phục vụ.
 *  Cùng công thức với `toStaticUrl()` trong @ama/shared — tách riêng ở đây để
 *  bundle của client không phải kéo theo code Node-only (fs/crypto) của package.
 */
function toStaticUrl(relPath?: string | null): string | undefined {
  if (!relPath) return undefined;
  const normalized = relPath.replace(/\\/g, "/").replace(/^\/+/, "");
  return `/api/static/${normalized}`;
}

export interface MediaVariant {
  id: string;
  variantNumber: number;
  storagePath: string;
  thumbnailPath?: string | null;
  thumbnailUrl?: string | null;
  fileName: string;
  mimeType: string;
  fileSize: number;
  width?: number | null;
  height?: number | null;
  format: string;
  duration?: number | null;
}

export interface MediaAsset {
  id: string;
  type: string;
  status: string;
  title?: string | null;
  prompt?: string | null;
  createdAt: string;
  variants?: MediaVariant[];
  provenance?: { source: string; aiModel?: string | null } | null;
  videoScenes?: { id: string; sceneNumber: number; duration: number }[];
  _count?: { usage: number };
  sourceBadge?: 'GENERATED' | 'UPLOADED' | 'IMPORTED'; // for UI badge
}

export interface ListResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

function buildQuery(params?: Record<string, unknown>) {
  if (!params) return "";
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") sp.set(k, String(v));
  });
  const s = sp.toString();
  return s ? `?${s}` : "";
}

/** URL phục vụ file từ storage qua API static */
export function mediaUrl(variant?: MediaVariant | null): string | undefined {
  if (!variant) return undefined;
  return toStaticUrl(variant.storagePath);
}

/** URL cho frame đã trích xuất (VideoFrame chỉ có storagePath). */
export function storageUrl(storagePath?: string | null): string | undefined {
  if (!storagePath) return undefined;
  return toStaticUrl(storagePath);
}

// ============ IMAGE ============
export function useImageList(params?: {
  page?: number;
  limit?: number;
  status?: string;
}) {
  return useQuery({
    queryKey: ["images", params],
    queryFn: () =>
      apiClient.get<ListResult<MediaAsset>>(`/image${buildQuery(params)}`),
    // Poll khi có asset đang GENERATING
    refetchInterval: (query) => {
      const items = query.state.data?.items ?? [];
      return items.some((i) => i.status === "GENERATING") ? 2000 : false;
    },
  });
}

export function useGenerateImage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (payload: {
      prompt: string;
      variantsCount?: number;
      aspectRatio?: string;
    }) =>
      apiClient.post<{ asset: MediaAsset; jobId: string }>(
        "/image/generate",
        payload,
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["images"] }),
    onError: (err) => toast(errMsg(err, "Không tạo được ảnh"), "error"),
  });
}

/** Tạo video từ danh sách ảnh (Ken Burns bằng FFmpeg — KHÔNG phải AI image-to-video). */
export function useImagesToVideo() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (payload: {
      imageAssetIds: string[];
      aspectRatio?: string;
      durationPerImage?: number;
      motion?: string;
      textOverlay?: string;
      title?: string;
    }) =>
      apiClient.post<{ asset: MediaAsset; jobId: string }>(
        "/video/from-images",
        payload,
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["videos"] });
      qc.invalidateQueries({ queryKey: ["media"] });
    },
    onError: (err) => toast(errMsg(err, "Không tạo được video từ ảnh"), "error"),
  });
}

/** Kiểm tra toàn vẹn media — phân loại file hỏng thật sự. */
export function useMediaIntegrity() {
  return useQuery({
    queryKey: ["media", "integrity"],
    queryFn: () =>
      apiClient.get<{
        total: number;
        ok: number;
        generating: number;
        missingFile: number;
        emptyFile: number;
        noVariant: number;
        failed: number;
        items: {
          id: string;
          type: string;
          status: string;
          kind: string;
          storagePath?: string;
          fileSize?: number;
        }[];
      }>("/media/integrity"),
  });
}

export function useImageDetail(id: string) {
  return useQuery({
    queryKey: ["images", id],
    queryFn: () => apiClient.get<MediaAsset>(`/image/${id}`),
    enabled: !!id,
    refetchInterval: (query) =>
      query.state.data?.status === "GENERATING" ? 2000 : false,
  });
}

export function useUploadImage() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (file: File) => {
      const fd = new FormData();
      fd.append("file", file);
      return apiClient.upload<MediaAsset>("/image/upload", fd);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["images"] }),
    onError: (err) => toast(errMsg(err, "Không tải được ảnh lên"), "error"),
  });
}

export function useDeleteImage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.delete(`/image/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["images"] }),
  });
}

// ============ VIDEO ============
export function useVideoList(params?: { page?: number; limit?: number }) {
  return useQuery({
    queryKey: ["videos", params],
    queryFn: () =>
      apiClient.get<ListResult<MediaAsset>>(`/video${buildQuery(params)}`),
    refetchInterval: (query) => {
      const items = query.state.data?.items ?? [];
      return items.some((i) => i.status === "GENERATING") ? 2000 : false;
    },
  });
}

export function useGenerateVideo() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (payload: {
      prompt: string;
      width?: number;
      height?: number;
      duration?: number;
      fps?: number;
    }) =>
      apiClient.post<{ asset: MediaAsset; jobId: string }>(
        "/video/generate",
        payload,
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["videos"] }),
    onError: (err) => toast(errMsg(err, "Không tạo được video"), "error"),
  });
}

export function useVideoDetail(id: string) {
  return useQuery({
    queryKey: ["videos", id],
    queryFn: () => apiClient.get<MediaAsset>(`/video/${id}`),
    enabled: !!id,
    refetchInterval: (query) =>
      query.state.data?.status === "GENERATING" ? 2000 : false,
  });
}

// ============ MEDIA LIBRARY ============
export function useMediaList(params?: {
  page?: number;
  limit?: number;
  type?: string;
  search?: string;
}) {
  return useQuery({
    queryKey: ["media", params],
    queryFn: () =>
      apiClient.get<ListResult<MediaAsset>>(`/media${buildQuery(params)}`),
  });
}

export function useMediaCollections() {
  return useQuery({
    queryKey: ["media", "collections"],
    queryFn: () =>
      apiClient.get<{ name: string; count: number }[]>("/media/collections"),
  });
}

/** Upload ảnh/video/audio/tài liệu vào Media Library (multipart). */
export function useUploadMedia() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: (file: File) => {
      const fd = new FormData();
      fd.append("file", file);
      return apiClient.upload<MediaAsset>("/media/upload", fd);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["media"] });
      qc.invalidateQueries({ queryKey: ["videos"] });
      qc.invalidateQueries({ queryKey: ["images"] });
    },
    onError: (err) => toast(errMsg(err, "Không tải được file lên"), "error"),
  });
}

export function useDeleteMedia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.delete(`/media/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["media"] });
      qc.invalidateQueries({ queryKey: ["images"] });
      qc.invalidateQueries({ queryKey: ["videos"] });
    },
  });
}

// ============ CONVERTER (VIDEO TO IMAGE) ============
export interface VideoFrame {
  id: string;
  frameNumber: number;
  timestamp: number;
  storagePath: string;
  width: number;
  height: number;
  blurScore?: number | null;
  brightnessScore?: number | null;
  selected: boolean;
}

export interface ExtractJobData {
  job: {
    id: string;
    status: string;
    totalFrames?: number | null;
    extractedFrames: number;
    error?: string | null;
  };
  frames: VideoFrame[];
}

export function useExtractFrames() {
  return useMutation({
    mutationFn: (payload: {
      assetId: string;
      method?: string;
      interval?: number;
      maxFrames?: number;
    }) =>
      apiClient.post<{ job: { id: string }; jobId: string }>(
        "/converter/extract",
        payload,
      ),
  });
}

export function useExtractJob(jobId: string | null) {
  return useQuery({
    queryKey: ["extractJob", jobId],
    queryFn: () => apiClient.get<ExtractJobData>(`/converter/jobs/${jobId}`),
    enabled: !!jobId,
    refetchInterval: (query) => {
      const status = query.state.data?.job.status;
      return status === "PENDING" || status === "PROCESSING" ? 2000 : false;
    },
  });
}

export function useSelectFrame(jobId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      frameId,
      selected,
    }: {
      frameId: string;
      selected?: boolean;
    }) => apiClient.post(`/converter/frames/${frameId}/select`, { selected }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["extractJob", jobId] }),
  });
}

export function useSaveFrames() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (jobId: string) =>
      apiClient.post<{ savedCount: number; assetIds: string[] }>(
        `/converter/jobs/${jobId}/save`,
        {},
      ),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["media"] });
      qc.invalidateQueries({ queryKey: ["images"] });
    },
  });
}

// ============ ANALYTICS ============
export interface AnalyticsOverview {
  totalReach: number;
  totalImpressions?: number;
  totalEngagement: number;
  engagementRate: number;
  totalClicks: number;
  totalReactions?: number;
  totalComments?: number;
  totalShares?: number;
  hasPlatformInsights?: boolean;
  dataSource?: string;
  lastSyncedAt?: string | null;
  contentCount: number;
  draftCount?: number;
  needsReviewCount?: number;
  approvedCount?: number;
  scheduledCount?: number;
  publishedCount: number;
  failedCount?: number;
  totalImages: number;
  totalVideos: number;
  totalMedia?: number;
  activeChannels?: number;
  activeCampaigns?: number;
  pendingApprovals?: number;
}

export function useAnalyticsOverview(params?: { from?: string; to?: string }) {
  return useQuery({
    queryKey: ["analytics", "overview", params],
    queryFn: () =>
      apiClient.get<AnalyticsOverview>(
        `/analytics/overview${buildQuery(params)}`,
      ),
  });
}

export function useAnalyticsTimeseries(params?: {
  from?: string;
  to?: string;
  metric?: string;
}) {
  return useQuery({
    queryKey: ["analytics", "timeseries", params],
    queryFn: () =>
      apiClient.get<{ date: string; value: number }[]>(
        `/analytics/timeseries${buildQuery(params)}`,
      ),
  });
}

export function useAnalyticsTopContent(params?: {
  from?: string;
  to?: string;
  limit?: number;
}) {
  return useQuery({
    queryKey: ["analytics", "top-content", params],
    queryFn: () =>
      apiClient.get<
        {
          id: string;
          title: string;
          status: string;
          totalReach: number;
          totalEngagement: number;
          publishedCount: number;
        }[]
      >(`/analytics/top-content${buildQuery(params)}`),
  });
}

export function useAnalyticsByChannel(params?: { from?: string; to?: string }) {
  return useQuery({
    queryKey: ["analytics", "by-channel", params],
    queryFn: () =>
      apiClient.get<
        {
          channelType: string;
          totalReach: number;
          totalEngagement: number;
          publishedCount: number;
        }[]
      >(`/analytics/by-channel${buildQuery(params)}`),
  });
}

// ============ PUBLISHING ============
export interface PublishingChannel {
  id: string;
  name: string;
  type: string;
  status: string;
  lastTestAt?: string | null;
}

export interface PublishingJobItem {
  id: string;
  status: string;
  error?: string | null;
  scheduledAt?: string | null;
  publishedAt?: string | null;
  createdAt: string;
  channel: { id: string; name: string; type: string };
  content: { id: string; title: string };
  results?: { id: string; externalId?: string | null; url?: string | null }[];
}

export function useChannels() {
  return useQuery({
    queryKey: ["publishing", "channels"],
    queryFn: () => apiClient.get<PublishingChannel[]>("/publishing/channels"),
  });
}

export function useCreateChannel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { name: string; type: string }) =>
      apiClient.post<PublishingChannel>("/publishing/channels", payload),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["publishing", "channels"] }),
  });
}

export function useDeleteChannel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.delete(`/publishing/channels/${id}`),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["publishing", "channels"] }),
  });
}

export function useTestChannel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiClient.post<{ success: boolean; message: string }>(
        `/publishing/channels/${id}/test`,
        {},
      ),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["publishing", "channels"] }),
  });
}

export function usePublishingJobs(params?: {
  page?: number;
  limit?: number;
  status?: string;
}) {
  return useQuery({
    queryKey: ["publishing", "jobs", params],
    queryFn: () =>
      apiClient.get<ListResult<PublishingJobItem>>(
        `/publishing/jobs${buildQuery(params)}`,
      ),
    refetchInterval: (query) => {
      const items = query.state.data?.items ?? [];
      return items.some((j) => j.status === "PROCESSING") ? 2000 : false;
    },
  });
}

export function useCreatePublishingJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      contentId: string;
      channelId: string;
      scheduledAt?: string;
    }) => apiClient.post<PublishingJobItem>("/publishing/jobs", payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["publishing", "jobs"] }),
  });
}

export function usePublishJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiClient.post<{ jobId: string }>(`/publishing/jobs/${id}/publish`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["publishing", "jobs"] }),
  });
}

export function useCancelJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiClient.post(`/publishing/jobs/${id}/cancel`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["publishing", "jobs"] }),
  });
}

// ============ QUALITY ============
export interface QualityCheckItem {
  id: string;
  status: string;
  score?: number | null;
  approvedAt?: string | null;
  rejectedReason?: string | null;
  content?: { id: string; title: string } | null;
  _count?: { issues: number };
}

export interface QualityIssueItem {
  id: string;
  rule: string;
  severity: string;
  message: string;
}

export function useQualityChecks(params?: {
  page?: number;
  limit?: number;
  status?: string;
}) {
  return useQuery({
    queryKey: ["quality", "checks", params],
    queryFn: () =>
      apiClient.get<ListResult<QualityCheckItem>>(
        `/quality/checks${buildQuery(params)}`,
      ),
    refetchInterval: (query) => {
      const items = query.state.data?.items ?? [];
      return items.some((c) => c.status === "PENDING" || c.status === "RUNNING")
        ? 2000
        : false;
    },
  });
}

export function useRunQualityCheck() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { contentId?: string; mediaAssetId?: string }) =>
      apiClient.post<{ check: QualityCheckItem; jobId: string }>(
        "/quality/checks",
        payload,
      ),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["quality", "checks"] }),
  });
}

export function useApproveCheck() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiClient.post(`/quality/checks/${id}/approve`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["quality", "checks"] });
      qc.invalidateQueries({ queryKey: ["content"] });
    },
  });
}

export function useRejectCheck() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      apiClient.post(`/quality/checks/${id}/reject`, { reason }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["quality", "checks"] }),
  });
}

export function useCheckIssues(checkId: string | null) {
  return useQuery({
    queryKey: ["quality", "issues", checkId],
    queryFn: () =>
      apiClient.get<QualityIssueItem[]>(`/quality/checks/${checkId}/issues`),
    enabled: !!checkId,
  });
}

// ============ TEAM ============
export interface TeamMember {
  id: string;
  role: string;
  status: string;
  joinedAt: string;
  user: { id: string; email: string };
}

export function useTeamMembers() {
  return useQuery({
    queryKey: ["team"],
    queryFn: () => apiClient.get<TeamMember[]>("/team"),
  });
}

export function useInviteMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { email: string; role: string }) =>
      apiClient.post<TeamMember>("/team/invite", payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["team"] }),
  });
}

export function useChangeMemberRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, role }: { id: string; role: string }) =>
      apiClient.patch<TeamMember>(`/team/${id}/role`, { role }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["team"] }),
  });
}

export function useRemoveMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.delete(`/team/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["team"] }),
  });
}

// ============ SETTINGS ============
export interface OrgInfo {
  id: string;
  name: string;
  createdAt: string;
}

export interface BrandInfo {
  id: string;
  name: string;
  voiceConfig: { tone?: string; language?: string } | null;
}

export interface AiConfig {
  provider: string;
  model: string;
  hasApiKey: boolean;
  apiKeyMasked: string | null;
  message?: string;
}

export function useOrgSettings() {
  return useQuery({
    queryKey: ["settings", "general"],
    queryFn: () => apiClient.get<OrgInfo>("/settings/general"),
  });
}

export function useUpdateOrgSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { name?: string }) =>
      apiClient.patch<OrgInfo>("/settings/general", payload),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: ["settings", "general"] }),
  });
}

export function useBrandSettings() {
  return useQuery({
    queryKey: ["settings", "brand"],
    queryFn: () => apiClient.get<BrandInfo>("/settings/brand"),
  });
}

export function useUpdateBrandSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      name?: string;
      voiceConfig?: Record<string, unknown>;
    }) => apiClient.patch<BrandInfo>("/settings/brand", payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["settings", "brand"] }),
  });
}

export function useAiSettings() {
  return useQuery({
    queryKey: ["settings", "ai"],
    queryFn: () => apiClient.get<AiConfig>("/settings/ai"),
  });
}
