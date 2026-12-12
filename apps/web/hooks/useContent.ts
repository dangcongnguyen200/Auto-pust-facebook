import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";

export interface ContentVersion {
  id: string;
  versionNumber: number;
  body: string;
  aiProvider: string;
  aiModel: string;
  createdAt: string;
}

export interface ContentVariant {
  id: string;
  variantNumber: number;
  body: string;
  strategy: string;
  score?: number | null;
  createdAt: string;
}

export interface Content {
  id: string;
  title: string;
  prompt?: string;
  status: string;
  contentType?: string;
  hashtags?: string | null;
  cta?: string | null;
  scheduledAt?: string | null;
  rejectedReason?: string | null;
  brandId?: string | null;
  campaignId?: string | null;
  brand?: { id: string; name: string } | null;
  campaign?: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
  versions?: ContentVersion[];
  variants?: ContentVariant[];
  mediaUsages?: {
    id: string;
    role: string;
    mediaAsset: {
      id: string;
      type: string;
      status: string;
      variants?: { id: string; storagePath: string; fileName: string }[];
    };
  }[];
  qualityChecks?: {
    id: string;
    status: string;
    score?: number | null;
    issues?: { id: string; rule: string; severity: string; message: string }[];
  }[];
  currentVersionId?: string | null;
  _count?: { versions: number; variants: number; mediaUsages: number };
}

export interface ContentListResult {
  items: Content[];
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

export function useContentList(params?: {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
  brandId?: string;
  campaignId?: string;
}) {
  return useQuery({
    queryKey: ["content", params],
    queryFn: () =>
      apiClient.get<ContentListResult>(`/content${buildQuery(params)}`),
  });
}

export function useContentDetail(id: string) {
  return useQuery({
    queryKey: ["content", id],
    queryFn: () => apiClient.get<Content>(`/content/${id}`),
    enabled: !!id,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return status === "GENERATING" ? 2000 : false;
    },
  });
}

export function useCreateContent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      title: string;
      prompt: string;
      brandId?: string;
      campaignId?: string;
      contentType?: string;
      hashtags?: string;
      cta?: string;
    }) => apiClient.post<Content>("/content", payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["content"] }),
  });
}

export function useUpdateContent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      ...payload
    }: {
      id: string;
      title?: string;
      body?: string;
      status?: string;
      hashtags?: string;
      cta?: string;
      brandId?: string;
      campaignId?: string;
    }) => apiClient.patch<Content>(`/content/${id}`, payload),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ["content"] });
      qc.invalidateQueries({ queryKey: ["content", vars.id] });
    },
  });
}

export function useDeleteContent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.delete(`/content/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["content"] }),
  });
}

export function useGenerateContent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: {
      contentId: string;
      prompt?: string;
      variantsCount?: number;
      temperature?: number;
      style?: string;
    }) => {
      const { contentId, ...body } = payload;
      return apiClient.post<{ jobId: string }>(
        `/content/${contentId}/generate`,
        body,
      );
    },
    onSuccess: (_data, vars) =>
      qc.invalidateQueries({ queryKey: ["content", vars.contentId] }),
  });
}

export function useApproveContent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiClient.post<Content>(`/content/${id}/approve`, {}),
    onSuccess: (_d, id) => {
      qc.invalidateQueries({ queryKey: ["content"] });
      qc.invalidateQueries({ queryKey: ["content", id] });
    },
  });
}

export function useSelectVariant(contentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (variantId: string) =>
      apiClient.post(`/content/${contentId}/variants/${variantId}/select`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["content", contentId] }),
  });
}

export function useRestoreVersion(contentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (versionId: string) =>
      apiClient.post(`/content/${contentId}/versions/${versionId}/restore`, {}),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["content", contentId] }),
  });
}
