import { IsString, IsOptional, IsUUID } from "class-validator";
import { Type } from "class-transformer";
import { IsInt } from "class-validator";

export class CreateCheckDto {
  @IsOptional()
  @IsUUID()
  contentId?: string;

  @IsOptional()
  @IsUUID()
  mediaAssetId?: string;
}

export class RejectCheckDto {
  @IsString()
  reason!: string;
}

export class ListChecksDto {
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
