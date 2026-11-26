import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';

jest.mock('bcrypt');

const bcryptMock = bcrypt as any;

function makeUser(overrides: Record<string, any> = {}) {
  return {
    id: 1,
    username: 'alice',
    name: 'Alice',
    password: 'hashed-password',
    refreshToken: 'hashed-refresh',
    tokenVersion: 0,
    isActive: true,
    mustChangePassword: false,
    roles: [{ id: 1, name: 'user', permissions: [] }],
    ...overrides,
  };
}

describe('AuthService', () => {
  let usersService: any;
  let jwtService: any;
  let configService: any;
  let auditService: any;
  let service: AuthService;

  beforeEach(() => {
    jest.clearAllMocks();

    usersService = {
      findByUsername: jest.fn(),
      findByIdWithRoles: jest.fn(),
      findAuthUserById: jest.fn(),
      recordFailedLogin: jest.fn(),
      resetLoginFailures: jest.fn(),
      updateRefreshToken: jest.fn(),
      updatePassword: jest.fn(),
      bumpTokenVersion: jest.fn(),
    };
    jwtService = {
      signAsync: jest.fn(),
      verifyAsync: jest.fn(),
      decode: jest.fn(),
    };
    configService = {
      get: jest.fn((key: string, defaultValue?: unknown) => {
        const config: Record<string, unknown> = {
          JWT_SECRET: 'a'.repeat(48),
          JWT_REFRESH_SECRET: 'b'.repeat(48),
          JWT_EXPIRATION: '15m',
          JWT_REFRESH_EXPIRATION: '7d',
        };
        return config[key] ?? defaultValue;
      }),
    };
    auditService = { log: jest.fn() };

    bcryptMock.compare.mockResolvedValue(true);
    bcryptMock.hash.mockResolvedValue('new-hash');
    bcryptMock.genSalt.mockResolvedValue('salt');
    jwtService.signAsync.mockResolvedValue('signed-token');

    service = new AuthService(
      usersService,
      jwtService,
      configService,
      auditService,
    );
  });

  describe('validateUser', () => {
    it('rejects a locked account and writes an audit log', async () => {
      usersService.findByUsername.mockResolvedValue(
        makeUser({ lockedUntil: new Date(Date.now() + 60_000) }),
      );

      await expect(service.validateUser('alice', 'pass', '127.0.0.1')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ details: { reason: 'locked' }, success: false }),
      );
    });

    it('rejects unknown users without touching login counters', async () => {
      usersService.findByUsername.mockResolvedValue(null);
      bcryptMock.compare.mockResolvedValue(false);

      await expect(service.validateUser('ghost', 'pass')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(usersService.recordFailedLogin).not.toHaveBeenCalled();
    });

    it('records a failed attempt for a wrong password', async () => {
      usersService.findByUsername.mockResolvedValue(makeUser());
      bcryptMock.compare.mockResolvedValue(false);

      await expect(service.validateUser('alice', 'wrong')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(usersService.recordFailedLogin).toHaveBeenCalledWith(1);
    });

    it('rejects inactive users even with a correct password', async () => {
      usersService.findByUsername.mockResolvedValue(makeUser({ isActive: false }));

      await expect(service.validateUser('alice', 'pass')).rejects.toThrow(
        UnauthorizedException,
      );
      expect(usersService.resetLoginFailures).not.toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ details: { reason: 'inactive' } }),
      );
    });

    it('returns the user without password/refreshToken on success', async () => {
      usersService.findByUsername.mockResolvedValue(makeUser());

      const result = await service.validateUser('alice', 'pass');

      expect(usersService.resetLoginFailures).toHaveBeenCalledWith(1);
      expect(result.password).toBeUndefined();
      expect(result.refreshToken).toBeUndefined();
      expect(result.username).toBe('alice');
    });
  });

  describe('refreshTokens', () => {
    it('rejects a token whose tokenVersion was revoked', async () => {
      jwtService.verifyAsync.mockResolvedValue({ sub: 1, tv: 0 });
      usersService.findByIdWithRoles.mockResolvedValue(
        makeUser({ tokenVersion: 2 }),
      );

      await expect(service.refreshTokens('refresh')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('revokes the whole chain when an old refresh token is reused', async () => {
      jwtService.verifyAsync.mockResolvedValue({ sub: 1, tv: 0 });
      usersService.findByIdWithRoles.mockResolvedValue(makeUser());
      bcryptMock.compare.mockResolvedValue(false);

      await expect(service.refreshTokens('old-refresh')).rejects.toThrow(
        ForbiddenException,
      );
      expect(usersService.bumpTokenVersion).toHaveBeenCalledWith(1);
      expect(usersService.updateRefreshToken).toHaveBeenCalledWith(1, null);
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'refresh-reuse', success: false }),
      );
    });

    it('rotates tokens on a valid refresh token', async () => {
      jwtService.verifyAsync.mockResolvedValue({ sub: 1, tv: 0 });
      usersService.findByIdWithRoles.mockResolvedValue(makeUser());
      usersService.findByUsername.mockResolvedValue(makeUser());

      const tokens = await service.refreshTokens('valid-refresh');

      expect(tokens).toEqual({
        access_token: 'signed-token',
        refresh_token: 'signed-token',
      });
      expect(usersService.updateRefreshToken).toHaveBeenCalledWith(1, 'new-hash');
    });
  });

  describe('changePassword', () => {
    it('rejects a wrong current password', async () => {
      usersService.findAuthUserById.mockResolvedValue(makeUser());
      bcryptMock.compare.mockResolvedValue(false);

      await expect(
        service.changePassword(1, 'wrong', 'NewPassword1!'),
      ).rejects.toThrow(BadRequestException);
      expect(usersService.updatePassword).not.toHaveBeenCalled();
    });

    it('rejects reusing the current password as the new one', async () => {
      usersService.findAuthUserById.mockResolvedValue(makeUser());
      bcryptMock.compare.mockResolvedValue(true);

      await expect(
        service.changePassword(1, 'SamePassword1!', 'SamePassword1!'),
      ).rejects.toThrow(BadRequestException);
    });

    it('updates the password and re-issues tokens for the current session', async () => {
      usersService.findAuthUserById.mockResolvedValue(makeUser());
      usersService.findByUsername.mockResolvedValue(
        makeUser({ tokenVersion: 1, mustChangePassword: false }),
      );
      bcryptMock.compare.mockResolvedValue(true);

      const result = await service.changePassword(1, 'OldPassword1!', 'NewPassword1!');

      expect(usersService.updatePassword).toHaveBeenCalledWith(
        1,
        'NewPassword1!',
        false,
      );
      expect(result.message).toContain('thành công');
      expect(result.user.mustChangePassword).toBe(false);
      expect(result.access_token).toBe('signed-token');
    });
  });
});
