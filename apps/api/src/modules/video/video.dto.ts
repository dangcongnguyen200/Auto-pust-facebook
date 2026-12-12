import {
  IsString,
  IsOptional,
  IsInt,
  IsIn,
  IsArray,
  IsNumber,
} from 'class-validator';
import { Type } from 'class-transformer';

export class GenerateVideoDto {
  @IsString()
  prompt!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  width?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  height?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  duration?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  fps?: number;

  @IsOptional()
  @IsIn(['16:9', '9:16', '1:1'])
  aspectRatio?: string;

  @IsOptional()
  @IsArray()
  scenes?: {
    prompt?: string;
    description?: string;
    duration?: number;
    textOverlay?: string;
    transition?: string;
  }[];
}

export const IMAGE_TO_VIDEO_MOTIONS = [
  'zoom_in',
  'zoom_out',
  'pan_left',
  'pan_right',
  'pan_up',
  'pan_down',
  'alternate',
  'random',
  'static',
] as const;

export const IMAGE_TO_VIDEO_TRANSITIONS = [
  'none',
  'fade',
  'crossfade',
  'dissolve',
  'wipeleft',
] as const;

export const TEXT_POSITIONS = [
  'top',
  'center',
  'bottom',
] as const;

export class ImageToVideoDto {
  @IsOptional()
  @IsString()
  title?: string;

  @IsArray()
  @IsString({ each: true })
  imageAssetIds!: string[];

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  durationPerImage?: number;

  /** Thời lượng riêng cho từng ảnh (theo thứ tự imageAssetIds). */
  @IsOptional()
  @IsArray()
  @IsNumber({}, { each: true })
  perImageDurations?: number[];

  @IsOptional()
  @IsIn(IMAGE_TO_VIDEO_MOTIONS as unknown as string[])
  motion?: string;

  /** Chuyển động riêng cho từng ảnh — ưu tiên hơn `motion`. */
  @IsOptional()
  @IsArray()
  @IsIn(IMAGE_TO_VIDEO_MOTIONS as unknown as string[], { each: true })
  motions?: string[];

  @IsOptional()
  @IsIn(IMAGE_TO_VIDEO_TRANSITIONS as unknown as string[])
  transition?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  transitionDuration?: number;

  @IsOptional()
  @IsIn(['16:9', '9:16', '1:1'])
  aspectRatio?: string;

  @IsOptional()
  @IsString()
  textOverlay?: string;

  @IsOptional()
  @IsString()
  subtitle?: string;

  @IsOptional()
  @IsIn(TEXT_POSITIONS as unknown as string[])
  textPosition?: string;

  @IsOptional()
  @IsString()
  textColor?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  textSize?: number;
}

export class ListVideoDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  limit?: number;
}
