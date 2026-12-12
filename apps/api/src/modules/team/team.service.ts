import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma.service';
import { InviteDto } from './team.dto';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  role: true,
  status: true,
  createdAt: true,
};

@Injectable()
export class TeamService {
  constructor(private readonly prisma: PrismaService) {}

  async getMembers(organizationId: string) {
    return this.prisma.membership.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'asc' },
      include: { user: { select: SAFE_USER_SELECT } },
    });
  }

  async inviteMember(
    organizationId: string,
    dto: InviteDto,
    inviterId: string,
  ) {
    const tempPassword = crypto.randomBytes(12).toString('base64url');
    const pwHash = await bcrypt.hash(tempPassword, 10);
    let user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email: dto.email,
          passwordHash: pwHash,
          role: dto.role as never,
          status: 'ACTIVE',
          organizationId,
        },
      });
    }
    const existing = await this.prisma.membership.findFirst({
      where: { userId: user.id, organizationId },
      include: { user: { select: SAFE_USER_SELECT } },
    });
    if (existing) return existing;

    return this.prisma.membership.create({
      data: {
        userId: user.id,
        organizationId,
        role: dto.role as never,
        status: 'ACTIVE',
        invitedBy: inviterId,
      },
      include: { user: { select: SAFE_USER_SELECT } },
    });
  }

  async changeRole(
    organizationId: string,
    id: string,
    role: string,
    actorId: string,
  ) {
    const membership = await this.prisma.membership.findFirst({
      where: { id, organizationId },
    });
    if (!membership) throw new NotFoundException('Không tìm thấy thành viên');
    if (membership.userId === actorId && membership.role === 'OWNER' && role !== 'OWNER') {
      throw new BadRequestException('Không thể tự hạ quyền OWNER của chính mình');
    }
    const updated = await this.prisma.membership.update({
      where: { id },
      data: { role: role as never },
      include: { user: { select: SAFE_USER_SELECT } },
    });
    await this.prisma.user.update({
      where: { id: membership.userId },
      data: { role: role as never },
    });
    return updated;
  }

  async setStatus(
    organizationId: string,
    id: string,
    status: 'ACTIVE' | 'SUSPENDED',
  ) {
    const membership = await this.prisma.membership.findFirst({
      where: { id, organizationId },
    });
    if (!membership) throw new NotFoundException('Không tìm thấy thành viên');
    if (membership.role === 'OWNER' && status === 'SUSPENDED') {
      throw new BadRequestException('Không thể tạm ngưng tài khoản OWNER');
    }
    return this.prisma.membership.update({
      where: { id },
      data: { status },
      include: { user: { select: SAFE_USER_SELECT } },
    });
  }

  async removeMember(organizationId: string, id: string, actorId: string) {
    const membership = await this.prisma.membership.findFirst({
      where: { id, organizationId },
    });
    if (!membership) throw new NotFoundException('Không tìm thấy thành viên');
    if (membership.userId === actorId) {
      throw new BadRequestException('Không thể tự xóa chính mình');
    }
    await this.prisma.membership.delete({ where: { id } });
    return { success: true };
  }
}
