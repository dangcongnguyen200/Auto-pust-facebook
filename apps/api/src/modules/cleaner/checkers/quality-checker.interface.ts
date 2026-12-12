export interface QualityChecker {
  name: string;
  check(input: any): Promise<any[]>;
}
