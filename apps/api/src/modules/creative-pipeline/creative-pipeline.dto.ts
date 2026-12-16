import {
  IsString,
  IsOptional,
  IsBoolean,
  IsArray,
  IsInt,
  IsIn,
  Min,
  Max,
} from 'class-validator';

export class RunCreativePipelineDto {
  @IsOptional()
  @IsString()
  brandId?: string;

  @IsOptional()
  @IsString()
  campaignId?: string;

  /** Bỏ trống = hệ thống tự chọn chủ đề theo brand/topicPool. */
  @IsOptional()
  @IsString()
  topic?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  topicPool?: string[];

  /** Kênh đăng đích; bỏ trống = tự chọn kênh mock đầu tiên nếu có. */
  @IsOptional()
  @IsString()
  channelId?: string;

  @IsOptional()
  @IsIn(['1:1', '16:9', '9:16', '4:5', '4:3', '3:4'])
  aspectRatio?: string;

  @IsOptional()
  @IsBoolean()
  withImage?: boolean;

  @IsOptional()
  @IsBoolean()
  withVideo?: boolean;

  @IsOptional()
  @IsBoolean()
  withThumbnail?: boolean;

  /** true = tạo publishing job chờ duyệt; không bao giờ tự đăng khi chưa duyệt. */
  @IsOptional()
  @IsBoolean()
  createPublishingJob?: boolean;
}

export class AutoContentDto {
  @IsOptional()
  @IsString()
  brandId?: string;

  @IsOptional()
  @IsString()
  campaignId?: string;

  @IsOptional()
  @IsString()
  topic?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  topicPool?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  count?: number;
}

export class ScheduleCreativePipelineDto extends RunCreativePipelineDto {
  /** Chu kỳ chạy tự động (phút). Tối thiểu 15 phút để tránh spam AI. */
  @IsInt()
  @Min(15)
  @Max(10080)
  everyMinutes!: number;
}


export class AddWebsiteDto {
  @IsString()
  url!: string;

  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  maxItems?: number;
}

export class WebsiteToPipelineDto {
  @IsOptional()
  @IsString()
  websiteId?: string;

  @IsOptional()
  @IsString()
  externalContentId?: string;

  @IsOptional()
  @IsString()
  brandId?: string;

  @IsOptional()
  @IsString()
  channelId?: string;

  @IsOptional()
  @IsIn(['1:1', '16:9', '9:16', '4:5', '4:3', '3:4'])
  aspectRatio?: string;
}

export class CreateClassifiedDestinationDto {
  @IsString()
  name!: string;

  /** Nền tảng rao vặt, vd chotot-like. Hiện chỉ chạy adapter mock. */
  @IsOptional()
  @IsString()
  platform?: string;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  region?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1440)
  minIntervalMinutes?: number;
}

export class CreateClassifiedListingDto {
  @IsString()
  contentId!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  price?: number;

  @IsOptional()
  @IsString()
  category?: string;

  @IsOptional()
  @IsString()
  region?: string;

  @IsOptional()
  @IsString()
  contact?: string;

  @IsOptional()
  @IsString()
  scheduledAt?: string;
}


export class CreateFacebookGroupDestinationDto {
  @IsString()
  name!: string;

  @IsOptional()
  @IsString()
  groupId?: string;

  @IsOptional()
  @IsString()
  groupUrl?: string;

  @IsOptional()
  @IsString()
  timezone?: string;

  /** Giờ đăng hằng ngày dạng HH:mm theo timezone của group. */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  scheduleTimes?: string[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1440)
  minIntervalMinutes?: number;
}

export class CreateFacebookGroupJobDto {
  @IsString()
  contentId!: string;

  /** Thời điểm đăng ISO; bỏ trống = giờ lịch gần nhất hoặc +1 phút để test. */
  @IsOptional()
  @IsString()
  scheduledAt?: string;
}

export class OrchestratorConfigDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsString()
  brandId?: string;

  @IsOptional()
  @IsString()
  goal?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  topicPool?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  websiteUrls?: string[];

  @IsOptional()
  @IsString()
  channelId?: string;

  @IsOptional()
  @IsIn(['facebook_page', 'facebook_group', 'classified_mock', 'mock'])
  destinationKind?: 'facebook_page' | 'facebook_group' | 'classified_mock' | 'mock';

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  maxPostsPerDay?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  maxCostUsdPerDay?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  qualityThreshold?: number;

  @IsOptional()
  @IsIn(['1:1', '16:9', '9:16', '4:5', '4:3', '3:4'])
  aspectRatio?: string;
}
