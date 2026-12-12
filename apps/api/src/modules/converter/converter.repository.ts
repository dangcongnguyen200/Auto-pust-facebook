import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
@Injectable()
export class ConverterRepository {
  constructor(private readonly prisma: PrismaService) {}
  async findJob(id: string) {
    return this.prisma['extractJob'].findUnique({ where: { id } });
  }
  async findJobs() {
    return this.prisma['extractJob'].findMany({
      orderBy: { createdAt: 'desc' },
    });
  }
  async findFrame(id: string) {
    return this.prisma['videoFrame'].findUnique({ where: { id } });
  }
  async findFrames(jobId: string) {
    return this.prisma['videoFrame'].findMany({ where: { jobId } });
  }
  async createJob(data: any) {
    return this.prisma['extractJob'].create({ data });
  }
  async updateJob(id: string, data: any) {
    return this.prisma['extractJob'].update({ where: { id }, data });
  }
  async createFrame(data: any) {
    return this.prisma['videoFrame'].create({ data });
  }
  async updateFrame(id: string, data: any) {
    return this.prisma['videoFrame'].update({ where: { id }, data });
  }
  async createMediaAsset(data: any) {
    return this.prisma['mediaAsset'].create({ data });
  }
  async updateMediaAsset(id: string, data: any) {
    return this.prisma['mediaAsset'].update({ where: { id }, data });
  }
}
