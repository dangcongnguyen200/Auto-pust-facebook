/**
 * Adapter interface cho Publishing Destinations đa đích.
 *
 * Đích hiện có:
 * - facebook_page: Graph API chính thức (module publishing + worker).
 * - classified_mock: web rao vặt/marketplace kiểu Chợ Tốt ở chế độ MOCK,
 *   chỉ tạo tin chờ duyệt/đã gửi mock, không đăng thật.
 * - classified_browser: dự kiến browser-agent trên phiên đăng nhập của
 *   chính người dùng, CHƯA triển khai; tuyệt đối không bypass captcha,
 *   không né chống bot, không spam/đăng trùng vi phạm điều khoản nền tảng.
 */

export type DestinationKind =
  | 'facebook_page'
  | 'classified_mock'
  | 'classified_browser';

export interface ClassifiedListingInput {
  title: string;
  description: string;
  price?: number | null;
  category?: string;
  region?: string;
  contact?: string;
  imagePaths: string[];
  videoPaths: string[];
}

export interface ClassifiedListing extends ClassifiedListingInput {
  platform: string;
  status: 'AWAITING_APPROVAL' | 'QUEUED' | 'SENT_MOCK' | 'FAILED';
  isMock: boolean;
  warnings: string[];
}

export interface DestinationAdapter {
  kind: DestinationKind;
  /** Kiểm tra tin đăng theo template của đích, trả danh sách lỗi/cảnh báo. */
  validateListing(input: ClassifiedListingInput): string[];
  /** Chuyển content + media thành tin đăng theo template đích. */
  buildListing(
    platform: string,
    input: ClassifiedListingInput,
  ): ClassifiedListing;
}

const MAX_TITLE = 120;
const MAX_DESCRIPTION = 5000;
const MAX_IMAGES = 10;

export class ClassifiedMockAdapter implements DestinationAdapter {
  kind: DestinationKind = 'classified_mock';

  validateListing(input: ClassifiedListingInput): string[] {
    const warnings: string[] = [];
    if (!input.title?.trim()) warnings.push('Thiếu tiêu đề tin đăng');
    if (input.title && input.title.length > MAX_TITLE) {
      warnings.push(`Tiêu đề dài hơn ${MAX_TITLE} ký tự, sẽ bị cắt`);
    }
    if (!input.description?.trim()) warnings.push('Thiếu mô tả tin đăng');
    if (input.description && input.description.length > MAX_DESCRIPTION) {
      warnings.push(`Mô tả dài hơn ${MAX_DESCRIPTION} ký tự, sẽ bị cắt`);
    }
    if (input.price === undefined || input.price === null) {
      warnings.push('Chưa có giá, tin rao vặt thường yêu cầu giá');
    }
    if (!input.category) warnings.push('Chưa chọn danh mục');
    if (!input.region) warnings.push('Chưa chọn khu vực');
    if (input.imagePaths.length === 0) {
      warnings.push('Chưa có ảnh, tin rao vặt không ảnh rất khó được duyệt/hiển thị');
    }
    if (input.imagePaths.length > MAX_IMAGES) {
      warnings.push(`Quá ${MAX_IMAGES} ảnh, chỉ giữ ${MAX_IMAGES} ảnh đầu`);
    }
    return warnings;
  }

  buildListing(
    platform: string,
    input: ClassifiedListingInput,
  ): ClassifiedListing {
    return {
      ...input,
      title: input.title.trim().slice(0, MAX_TITLE),
      description: input.description.trim().slice(0, MAX_DESCRIPTION),
      imagePaths: input.imagePaths.slice(0, MAX_IMAGES),
      platform,
      status: 'AWAITING_APPROVAL',
      isMock: true,
      warnings: this.validateListing(input),
    };
  }
}

export function getDestinationAdapter(
  kind: DestinationKind,
): DestinationAdapter {
  if (kind === 'classified_mock') return new ClassifiedMockAdapter();
  throw new Error(
    `Adapter ${kind} chưa triển khai trong creative-pipeline ` +
      '(facebook_page dùng module publishing; classified_browser chưa làm, ' +
      'không bypass captcha/chống bot)',
  );
}
