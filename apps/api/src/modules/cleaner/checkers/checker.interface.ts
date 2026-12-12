export interface QualityIssue {
  severity: 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';
  category: string;
  message: string;
  context?: any;
  suggestion?: string;
}
export interface CheckerInput {
  body?: string;
  title?: string;
  mediaType?: string;
  bannedKeywords?: string[];
  [key: string]: any;
}
export type { QualityChecker } from './quality-checker.interface';
