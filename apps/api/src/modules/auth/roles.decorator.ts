import { SetMetadata, createParamDecorator, ExecutionContext, UnauthorizedException } from '@nestjs/common';
export const ROLES_KEY = 'roles';
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext) => {
    const request = context.switchToHttp().getRequest();
    if (!request.user) throw new UnauthorizedException('Bạn không có quyền truy cập');
    return request.user;
  },
);
