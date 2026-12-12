import { QualityChecker } from './quality-checker.interface';
export const textKeywordsChecker: QualityChecker = {
  name: 'text-keywords',
  async check(input: any) {
    const issues: any[] = [];
    const bodyLower = (input.body || '').toLowerCase();
    const bannedKeywords = input.bannedKeywords || [];
    const foundKeywords = bannedKeywords.filter((kw: string) => bodyLower.includes(kw.toLowerCase()));
    if (foundKeywords.length > 0) {
      issues.push({
        severity: 'WARNING',
        category: 'keywords',
        message: `Tìm thấy từ khóa bị cấm: ${foundKeywords.join(', ')}`,
      });
    }
    return issues;
  },
};
