import { IsString, IsOptional, IsObject, IsIn, IsBoolean } from "class-validator";

export class UpdateGeneralDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  timezone?: string;

  @IsOptional()
  @IsString()
  language?: string;

  @IsOptional()
  @IsBoolean()
  approvalRequired?: boolean;
}

export class UpdateBrandDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsObject()
  voiceConfig?: Record<string, unknown>;
}

export class UpdateAiDto {
  @IsOptional()
  @IsIn(["mock", "openai"])
  provider?: string;

  @IsOptional()
  @IsString()
  model?: string;

  @IsOptional()
  @IsString()
  apiKey?: string;
}
