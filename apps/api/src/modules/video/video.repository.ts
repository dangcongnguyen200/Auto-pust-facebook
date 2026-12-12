import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
@Injectable()
export class VideoRepository {
  constructor(private readonly prisma: PrismaService) {}
  async findAll(_params: any) {
    return this.prisma['mediaAsset'].findMany({
      where: { type: 'VIDEO' as any },
      orderBy: { createdAt: 'desc' },
    });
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
  async createVariant(data: any) {
    return this.prisma['mediaVariant'].create({ data });
  }
  async createProvenance(data: any) {
    return this.prisma['mediaProvenance'].create({ data });
  }
  async createUsage(data: any) {
    return this.prisma['mediaUsage'].create({ data });
  }
}
