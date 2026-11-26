import {
  CallHandler,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { ALLOW_WHEN_MUST_CHANGE_PASSWORD } from '../decorators/allow-when-must-change-password.decorator';

/**
 * Blocks every authenticated API while the user still has to change their
 * password (first login / admin reset). Only routes marked with
 * @AllowWhenMustChangePassword() pass through.
 */
@Injectable()
export class MustChangePasswordInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest();
    const user = request?.user;

    if (!user?.mustChangePassword) {
      return next.handle();
    }

    const allowed = this.reflector.getAllAndOverride<boolean>(
      ALLOW_WHEN_MUST_CHANGE_PASSWORD,
      [context.getHandler(), context.getClass()],
    );
    if (allowed) {
      return next.handle();
    }

    throw new ForbiddenException(
      'Bạn cần đổi mật khẩu trước khi sử dụng chức năng khác',
    );
  }
}
