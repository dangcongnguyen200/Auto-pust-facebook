import { QualityChecker } from './quality-checker.interface';
export const textLinksChecker: QualityChecker = {
  name: 'text-links',
  async check(input: any) {
    const issues: any[] = [];
    const body = input.body || '';
    const linkRegex = /https?:\/\/[^\s]+/g;
    const links = body.match(linkRegex) || [];
    if (links.length > 5) {
      issues.push({
        severity: 'WARNING',
        category: 'links',
        message: `Có quá nhiều link (${links.length}), có thể bị coi là spam`,
      });
    }
    return issues;
  },
};
