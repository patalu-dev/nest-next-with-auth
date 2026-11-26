import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { randomBytes, timingSafeEqual } from 'crypto';

export const CSRF_COOKIE_NAME = 'csrf_token';
export const CSRF_HEADER_NAME = 'x-csrf-token';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function generateCsrfToken(): string {
  return randomBytes(32).toString('hex');
}

function tokensEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
}

/**
 * Double-submit cookie CSRF protection for state-changing requests.
 * Skipped when there is no session cookie yet (login) or when the request
 * does not use cookies (JwtAuthGuard will reject those anyway).
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const method = String(request.method || '').toUpperCase();
    if (SAFE_METHODS.has(method)) {
      return true;
    }

    if (String(request.path || '').endsWith('/auth/login')) {
      return true;
    }

    const cookies = request.cookies || {};
    const hasSessionCookie = Boolean(cookies.access_token || cookies.refresh_token);
    if (!hasSessionCookie) {
      return true;
    }

    const cookieToken = cookies[CSRF_COOKIE_NAME];
    const headerToken = request.headers?.[CSRF_HEADER_NAME];
    if (
      typeof cookieToken !== 'string' ||
      typeof headerToken !== 'string' ||
      !tokensEqual(cookieToken, headerToken)
    ) {
      throw new ForbiddenException('CSRF token missing or invalid');
    }

    return true;
  }
}
