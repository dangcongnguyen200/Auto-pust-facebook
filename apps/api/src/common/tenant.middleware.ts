import { Injectable, NestMiddleware } from '@nestjs/common';
@Injectable()
export class TenantMiddleware implements NestMiddleware {
  use(req: any, _res: any, next: any) {
    const organizationId = req.headers['x-organization-id'] || req.user?.organizationId;
    req.organizationId = organizationId;
    next();
  }
}
