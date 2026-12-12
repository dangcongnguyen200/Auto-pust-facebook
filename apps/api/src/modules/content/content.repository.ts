import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
@Injectable()
export class ContentRepository {
  constructor(private readonly prisma: PrismaService) {}
  async findAll(_params: any) {
    return this.prisma['content'].findMany({
      orderBy: { createdAt: 'desc' },
    });
  }
  async findOne(id: string) {
    return this.prisma['content'].findUnique({ where: { id } });
  }
  async create(data: any) {
    return this.prisma['content'].create({ data });
  }
  async updateTitle(id: string, title: string) {
    return this.prisma['content'].update({
      where: { id },
      data: { title },
    });
  }
  async delete(id: string) {
    return this.prisma['content'].delete({ where: { id } });
  }
}
