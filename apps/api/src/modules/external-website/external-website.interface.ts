export interface ExternalWebsite {
  id: string;
  url: string;
  title?: string;
  description?: string;
  canonicalUrl?: string;
  name?: string;
  status: 'active' | 'inactive' | 'error';
  lastChecked: Date;
  contentHash?: string;
  syncStatus: 'pending' | 'success' | 'failed' | 'skipped';
  syncLastAttempt?: Date;
  syncLastSuccess?: Date;
  metadata: {
    type: 'website' | 'rss' | 'sitemap' | 'api' | 'unknown';
    source?: string;
    fetchError?: string;
  };
  metadataLastChecked?: Date;
  organizationId: string;
}

export interface WebsiteSyncResult {
  success: boolean;
  content?: any;
  error?: string;
  newContent: boolean;
  duplicate: boolean;
}

export interface SyncWebsiteDto {
  url: string;
  force?: boolean;
}

export interface CheckWebsiteDto {
  url: string;
}