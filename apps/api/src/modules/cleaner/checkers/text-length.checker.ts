import { QualityChecker } from './quality-checker.interface';
export const textLengthChecker: QualityChecker = {
  name: 'text-length',
  async check(input: any) {
    const issues: any[] = [];
    const body = input.body || '';
    if (body.length < 50) {
      issues.push({
        severity: 'WARNING',
        category: 'length',
        message: 'Nội dung quá ngắn (dưới 50 ký tự)',
      });
    }
    if (body.length > 10000) {
      issues.push({
        severity: 'WARNING',
        category: 'length',
        message: 'Nội dung quá dài (trên 10000 ký tự)',
      });
    }
    return issues;
  },
};
