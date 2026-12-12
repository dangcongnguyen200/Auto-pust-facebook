import { IsOptional, IsInt, IsString, IsIn } from "class-validator";
import { Type } from "class-transformer";

export class ListMediaDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  limit?: number;

  @IsOptional()
  @IsIn(["IMAGE", "VIDEO", "AUDIO", "DOCUMENT"])
  type?: string;

  @IsOptional()
  @IsString()
  search?: string;
}
