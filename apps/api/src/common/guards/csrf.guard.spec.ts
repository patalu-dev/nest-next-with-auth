import { ForbiddenException } from '@nestjs/common';
import { CsrfGuard } from './csrf.guard';

function contextFor(request: Record<string, any>) {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as any;
}

describe('CsrfGuard', () => {
  const guard = new CsrfGuard();

  it('allows safe methods', () => {
    expect(
      guard.canActivate(contextFor({ method: 'GET', path: '/api/users' })),
    ).toBe(true);
  });

  it('skips login even when an old session cookie exists', () => {
    expect(
      guard.canActivate(
        contextFor({
          method: 'POST',
          path: '/api/auth/login',
          cookies: { access_token: 'a', csrf_token: 'one' },
          headers: { 'x-csrf-token': 'two' },
        }),
      ),
    ).toBe(true);
  });

  it('skips state-changing requests without a session cookie', () => {
    expect(
      guard.canActivate(
        contextFor({ method: 'POST', path: '/api/auth/logout', cookies: {} }),
      ),
    ).toBe(true);
  });

  it('rejects a missing CSRF header when a session cookie exists', () => {
    expect(() =>
      guard.canActivate(
        contextFor({
          method: 'POST',
          path: '/api/users',
          cookies: { access_token: 'a', csrf_token: 'token' },
          headers: {},
        }),
      ),
    ).toThrow(ForbiddenException);
  });

  it('rejects mismatched tokens', () => {
    expect(() =>
      guard.canActivate(
        contextFor({
          method: 'POST',
          path: '/api/users',
          cookies: { access_token: 'a', csrf_token: 'one' },
          headers: { 'x-csrf-token': 'two' },
        }),
      ),
    ).toThrow(ForbiddenException);
  });

  it('accepts a matching double-submit token', () => {
    expect(
      guard.canActivate(
        contextFor({
          method: 'POST',
          path: '/api/users',
          cookies: { access_token: 'a', csrf_token: 'same-token' },
          headers: { 'x-csrf-token': 'same-token' },
        }),
      ),
    ).toBe(true);
  });
});
