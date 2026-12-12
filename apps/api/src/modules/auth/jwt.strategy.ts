import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { PrismaService } from '../../prisma.service';
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly prisma: PrismaService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: process.env['JWT_SECRET'] || 'your-secret-key',
    });
  }
  async validate(payload: any) {
    const user = await this.prisma['user'].findUnique({
      where: { id: payload.sub },
    });
    if (!user) throw new UnauthorizedException();
    if (user.status === 'PENDING')
      throw new UnauthorizedException('Tài khoản đang chờ duyệt');
    if (user.status === 'REJECTED')
      throw new UnauthorizedException('Tài khoản đã bị từ chối');
    return { userId: user.id, email: user.email, role: user.role, organizationId: user.organizationId };
  }
}
