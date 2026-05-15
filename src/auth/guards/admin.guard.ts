import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';

@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const user = req.user as { role?: UserRole } | undefined;

    if (!user || user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Доступ только для администратора');
    }
    return true;
  }
}
