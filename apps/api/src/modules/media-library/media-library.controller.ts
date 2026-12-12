import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Delete,
  Body,
  Query,
  UseGuards,
  UploadedFile,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { MediaLibraryService } from './media-library.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';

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

// Fix UTF-8 encoding for Vietnamese filenames
// multer/busboy often converts UTF-8 to latin1, so we decode back
function fixFilename(originalname: string): string {
  try {
    return Buffer.from(originalname, 'latin1').toString('utf8');
  } catch {
    return originalname;
  }
}

@Controller('media')
@UseGuards(JwtAuthGuard)
export class MediaLibraryController {
  constructor(private readonly mediaLibraryService: MediaLibraryService) {}

  @Get()
  async findAll(
    @Query() query: Record<string, string>,
    @CurrentUser() user: ReqUser,
  ) {
    return this.mediaLibraryService.findAll(user.organizationId, {
      page: query['page'] ? Number(query['page']) : undefined,
      limit: query['limit'] ? Number(query['limit']) : undefined,
      type: query['type'],
      search: query['search'],
      collectionId: query['collectionId'],
      favorite: query['favorite'] === 'true',
    });
  }

  @Get('collections')
  async getCollections(@CurrentUser() user: ReqUser) {
    return this.mediaLibraryService.getCollections(user.organizationId);
  }

  @Post('collections')
  async createCollection(
    @Body() body: { name: string; description?: string },
    @CurrentUser() user: ReqUser,
  ) {
    return this.mediaLibraryService.createCollection(user.organizationId, body);
  }

  @Delete('collections/:id')
  async deleteCollection(
    @Param('id') id: string,
    @CurrentUser() user: ReqUser,
  ) {
    return this.mediaLibraryService.deleteCollection(user.organizationId, id);
  }

  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async upload(
    @UploadedFile() file: UploadedFilePayload | undefined,
    @Body('collectionId') collectionId: string | undefined,
    @CurrentUser() user: ReqUser,
  ) {
    if (!file) throw new BadRequestException('Thiếu file upload');
    // Fix UTF-8 filename encoding
    file.originalname = fixFilename(file.originalname);
    return this.mediaLibraryService.upload(
      user.organizationId,
      file!,
      collectionId,
    );
  }

  @Post('cleanup-broken')
  async cleanupBroken(@CurrentUser() user: ReqUser) {
    return this.mediaLibraryService.cleanupBroken(user.organizationId);
  }

  @Get('stats')
  async stats(@CurrentUser() user: ReqUser) {
    return this.mediaLibraryService.stats(user.organizationId);
  }

  @Get('integrity')
  async integrity(@CurrentUser() user: ReqUser) {
    return this.mediaLibraryService.verifyIntegrity(user.organizationId);
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.mediaLibraryService.findOne(user.organizationId, id);
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body()
    body: {
      title?: string;
      isFavorite?: boolean;
      tags?: string[];
      collectionId?: string | null;
    },
    @CurrentUser() user: ReqUser,
  ) {
    return this.mediaLibraryService.update(user.organizationId, id, body);
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @CurrentUser() user: ReqUser) {
    return this.mediaLibraryService.remove(user.organizationId, id);
  }
}
