import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { PrismaService } from "../../prisma.service";
import { Queue } from "bull";
import { InjectQueue } from "@nestjs/bull";
import { CreateCheckDto, ListChecksDto } from "./quality.dto";

@Injectable()
export class QualityService {
  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue("quality.check") private readonly checkQueue: Queue,
  ) {}

  /** Danh sách check: pagination + filter status */
  async findAll(organizationId: string, params: ListChecksDto) {
    const page = params.page ?? 1;
    const limit = Math.min(params.limit ?? 20, 100);
    const where: Record<string, unknown> = { organizationId };
    if (params.status) where["status"] = params.status;

    const [items, total] = await Promise.all([
      this.prisma.qualityCheck.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          content: { select: { id: true, title: true } },
          _count: { select: { issues: true } },
        },
      }),
      this.prisma.qualityCheck.count({ where }),
    ]);
    return { items, total, page, limit };
  }

  async findOne(organizationId: string, id: string) {
    const check = await this.prisma.qualityCheck.findFirst({
      where: { id, organizationId },
      include: {
        content: { select: { id: true, title: true } },
        issues: { orderBy: { createdAt: "asc" } },
      },
    });
    if (!check) throw new NotFoundException("Không tìm thấy check");
    return check;
  }

  /** Tạo check và trigger worker */
  async create(organizationId: string, dto: CreateCheckDto) {
    if (!dto.contentId && !dto.mediaAssetId) {
      throw new BadRequestException("Cần contentId hoặc mediaAssetId");
    }
    if (dto.contentId) {
      const content = await this.prisma.content.findFirst({
        where: { id: dto.contentId, organizationId },
      });
      if (!content) throw new NotFoundException("Không tìm thấy content");
    }
    if (dto.mediaAssetId) {
      const asset = await this.prisma.mediaAsset.findFirst({
        where: { id: dto.mediaAssetId, organizationId },
      });
      if (!asset) throw new NotFoundException("Không tìm thấy media asset");
    }

    const check = await this.prisma.qualityCheck.create({
      data: {
        organizationId,
        contentId: dto.contentId,
        mediaAssetId: dto.mediaAssetId,
        status: "PENDING",
      },
    });
    const job = await this.checkQueue.add(
      "check",
      { checkId: check.id },
      { attempts: 2, backoff: { type: "exponential", delay: 3000 } },
    );
    return { check, jobId: String(job.id) };
  }

  /** Approve check → content APPROVED */
  async approve(organizationId: string, id: string) {
    const check = await this.prisma.qualityCheck.findFirst({
      where: { id, organizationId },
    });
    if (!check) throw new NotFoundException("Không tìm thấy check");
    if (check.status !== "PASSED" && check.status !== "FAILED") {
      throw new BadRequestException("Check chưa hoàn tất, không thể approve");
    }
    const updated = await this.prisma.qualityCheck.update({
      where: { id },
      data: { approvedAt: new Date() },
    });
    if (check.contentId) {
      await this.prisma.content.update({
        where: { id: check.contentId },
        data: { status: "APPROVED" },
      });
    }
    return updated;
  }

  /** Reject check với reason */
  async reject(organizationId: string, id: string, reason: string) {
    const check = await this.prisma.qualityCheck.findFirst({
      where: { id, organizationId },
    });
    if (!check) throw new NotFoundException("Không tìm thấy check");
    return this.prisma.qualityCheck.update({
      where: { id },
      data: { rejectedReason: reason },
    });
  }

  async getIssues(organizationId: string, checkId: string) {
    const check = await this.prisma.qualityCheck.findFirst({
      where: { id: checkId, organizationId },
    });
    if (!check) throw new NotFoundException("Không tìm thấy check");
    return this.prisma.qualityIssue.findMany({
      where: { checkId },
      orderBy: { createdAt: "asc" },
    });
  }
}
