import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthService, STAFF } from './auth.service';

export const COOKIE = 'sim_at';
export const StaffOnly = () => SetMetadata('staff', true);
export const AdminOnly = () => SetMetadata('admin', true);

/** Signed-in Yugminds user from the sim_at cookie → req.simUser. @StaffOnly() also requires teacher/school admin/admin; @AdminOnly() a YugMinds admin. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private auth: AuthService, private reflector: Reflector) {}

  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest();
    req.simUser = await this.auth.fromToken(req.cookies?.[COOKIE]);
    const meta = (k: string) => this.reflector.getAllAndOverride(k, [ctx.getHandler(), ctx.getClass()]);
    if (meta('staff') && !STAFF.includes(req.simUser.role)) throw new ForbiddenException();
    if (meta('admin') && req.simUser.role !== 'admin') throw new ForbiddenException();
    return true;
  }
}
