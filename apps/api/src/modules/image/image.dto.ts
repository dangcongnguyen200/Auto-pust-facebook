import { IsString, IsOptional, IsInt, IsIn } from 'class-validator';
import { Type } from 'class-transformer';

export class GenerateImageDto {
  @IsString()
  prompt!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  variantsCount?: number;

  @IsOptional()
  @IsIn(['1:1', '16:9', '9:16', '4:5', '4:3', '3:4'])
  aspectRatio?: string;

  @IsOptional()
  @IsString()
  brandId?: string;
}

export class ListImageDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  limit?: number;

  @IsOptional()
  @IsString()
  status?: string;
}

export class TransformImageDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  width?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  height?: number;

  @IsOptional()
  @IsIn(['jpg', 'png', 'webp'])
  format?: 'jpg' | 'png' | 'webp';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  quality?: number;

  @IsOptional()
  @IsString()
  watermarkText?: string;
}

export class CreateImageDto extends GenerateImageDto {}
