import {
  IsOptional,
  IsInt,
  IsBoolean,
  IsIn,
  IsUUID,
  IsNumber,
} from 'class-validator';
import { Type } from 'class-transformer';

export class ExtractFramesDto {
  @IsUUID()
  assetId!: string;

  @IsOptional()
  @IsIn(['ALL', 'INTERVAL', 'SMART'])
  method?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  interval?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  maxFrames?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  startTime?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  endTime?: number;

  @IsOptional()
  @IsIn(['jpg', 'png', 'webp'])
  format?: string;
}

export class SelectFrameDto {
  @IsOptional()
  @IsBoolean()
  selected?: boolean;
}

export class SaveFramesDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  limit?: number;
}
