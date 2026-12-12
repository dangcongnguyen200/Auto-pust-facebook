import { Injectable } from '@nestjs/common';

export interface ContentTransformation {
  id: string;
  originalContentId: string;
  transformations: TransformationStep[];
  createdAt: Date;
  appliedAt?: Date;
  status: 'pending' | 'completed' | 'failed';
}

export interface TransformationStep {
  type: 'rewrite' | 'summarize' | 'headline' | 'cta' | 'caption' | 'prompt' | 'video';
  input: string;
  output: string;
  model?: string;
  prompt: string;
  metadata?: any;
}

export interface ContentTransformationResult {
  originalId: string;
  transformations: TransformationStep[];
  result: any;
  generatedAt: Date;
}

export interface UniversalContent {
  id: string;
  title: string;
  content: string;
  excerpt: string;
  featuredImage: string | null;
  images: string[];
  meta: {
    sourceUrl: string;
    sourceType: 'website' | 'rss' | 'sitemap' | 'api' | 'manual';
    publishedDate: Date | null;
    lastSynced: Date;
    hash: string;
    transformations: TransformationStep[];
  };
  channelSpecific: {
    facebook: string;
    twitter: string;
    linkedin: string;
    instagram: string;
  };
}