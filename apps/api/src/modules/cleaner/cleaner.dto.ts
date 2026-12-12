import { IsString, IsOptional } from 'class-validator';
export class CreateCheckDto {
  @IsString()
  contentType!: string;
  @IsString()
  contentId!: string;
  @IsOptional()
  @IsString()
  body?: string;
}
export class ApproveDto {
  @IsOptional()
  @IsString()
  note?: string;
}
export class RejectDto {
  @IsString()
  reason!: string;
}
export class CheckResultDto {
  @IsString()
  status!: string;
}
export class PublishingCheckDto {
  @IsString()
  publishingJobId!: string;
}
