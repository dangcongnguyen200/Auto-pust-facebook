import {
  IsString,
  IsOptional,
  IsInt,
  IsDateString,
  IsObject,
  IsIn,
} from "class-validator";
import { Type } from "class-transformer";

export class CreateChannelDto {
  @IsString()
  name!: string;

  @IsIn(["facebook", "wordpress", "zalo", "mock"])
  type!: string;

  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;
}

export class CreateJobDto {
  @IsString()
  contentId!: string;

  @IsString()
  channelId!: string;

  @IsOptional()
  @IsDateString()
  scheduledAt?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  priority?: number;
}

export class ListJobsDto {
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
