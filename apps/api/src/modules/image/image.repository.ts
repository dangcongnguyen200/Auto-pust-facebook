import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { ListImageDto } from './image.dto';
@Injectable()
export class ImageRepository {
  constructor(private readonly prisma: PrismaService) {}
  async findAll(dto: ListImageDto) {
    const page = dto.page || 1;
    const limit = dto.limit || 20;
    const skip = (page - 1) * limit;
    const where: any = {};
    if ((dto as { status?: string }).status) where.status = (dto as { status?: string }).status;
    const [items, total] = await this.prisma['$transaction']([
      this.prisma['mediaAsset'].findMany({
        where, skip, take: limit, orderBy: { createdAt: 'desc' },
      }),
      this.prisma['mediaAsset'].count({ where }),
    ]);
    return { items, total, page, limit };
  }
  async findOne(id: string) {
    return this.prisma['mediaAsset'].findUnique({ where: { id } });
  }
  async create(data: any) {
    return this.prisma['mediaAsset'].create({ data });
  }
  async update(id: string, data: any) {
    return this.prisma['mediaAsset'].update({ where: { id }, data });
  }
  async delete(id: string) {
    return this.prisma['mediaAsset'].delete({ where: { id } });
  }
}
