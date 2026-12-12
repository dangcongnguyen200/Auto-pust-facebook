import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
  UploadedFile,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ImageService } from "./image.service";
import { GenerateImageDto, TransformImageDto } from "./image.dto";
import { JwtAuthGuard } from "../auth/jwt-auth.guard";
import { CurrentUser } from "../auth/current-user.decorator";

interface ReqUser {
  userId: string;
  organizationId: string;
}

interface UploadedFilePayload {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

@Controller("image")
@UseGuards(JwtAuthGuard)
export class ImageController {
  constructor(private readonly imageService: ImageService) {}

  @Get()
  async list(
    @Query() query: Record<string, string>,
    @CurrentUser() user: ReqUser,
  ) {
    return this.imageService.list(user.organizationId, {
      page: query["page"] ? Number(query["page"]) : undefined,
      limit: query["limit"] ? Number(query["limit"]) : undefined,
      status: query["status"],
    });
  }

  @Get(":id")
  async detail(@Param("id") id: string, @CurrentUser() user: ReqUser) {
    return this.imageService.detail(user.organizationId, id);
  }

  /** Generate ảnh: tạo asset + đẩy queue, trả jobId để UI poll */
  @Post("generate")
  async generate(@Body() dto: GenerateImageDto, @CurrentUser() user: ReqUser) {
    return this.imageService.generate(user.organizationId, dto);
  }

  /** Upload multipart file */
  @Post("upload")
  @UseInterceptors(FileInterceptor("file"))
  async upload(
    @UploadedFile() file: UploadedFilePayload | undefined,
    @CurrentUser() user: ReqUser,
  ) {
    return this.imageService.upload(user.organizationId, file!);
  }

  @Post(":id/transform")
  async transform(
    @Param("id") id: string,
    @Body() dto: TransformImageDto,
    @CurrentUser() user: ReqUser,
  ) {
    return this.imageService.transform(user.organizationId, id, dto);
  }

  @Delete(":id")
  async remove(@Param("id") id: string, @CurrentUser() user: ReqUser) {
    return this.imageService.remove(user.organizationId, id);
  }
}
