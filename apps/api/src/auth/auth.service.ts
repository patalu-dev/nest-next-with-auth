import {
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
  ) {}

  async validateUser(username: string, pass: string, ip?: string): Promise<any> {
    const user = await this.usersService.findByUsername(username);

    if (user?.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
      await this.auditService.log({
        actorUsername: username,
        action: 'login',
        subject: 'Auth',
        success: false,
        ip,
        details: { reason: 'locked' },
      });
      throw new UnauthorizedException('Tài khoản hoặc mật khẩu không chính xác');
    }

    // Dummy compare so response time does not reveal whether the user exists.
    const DUMMY_HASH = '$2b$10$C6UzMDM.H6dfI/f/IKcEe.Qr7kHeuG5vB0vJ9vJ9vJ9vJ9vJ9vJ9u';
    const hashToCompare = user ? user.password : DUMMY_HASH;
    const passOk = await bcrypt.compare(pass ?? '', hashToCompare).catch(() => false);

    if (!user || !passOk) {
      if (user) await this.usersService.recordFailedLogin(user.id);
      await this.auditService.log({
        actorId: user?.id,
        actorUsername: username,
        action: 'login',
        subject: 'Auth',
        success: false,
        ip,
        details: { reason: 'invalid-credentials' },
      });
      throw new UnauthorizedException('Tài khoản hoặc mật khẩu không chính xác');
    }

    if (!user.isActive) {
      await this.auditService.log({
        actorId: user.id,
        actorUsername: user.username,
        action: 'login',
        subject: 'Auth',
        success: false,
        ip,
        details: { reason: 'inactive' },
      });
      throw new UnauthorizedException('Tài khoản của bạn đã bị khóa');
    }

    await this.usersService.resetLoginFailures(user.id);

    const { password: _password, refreshToken: _refreshToken, ...result } = user;
    return result;
  }

  async getTokens(
    userId: number,
    username: string,
    roleIds: number[],
    tokenVersion = 0,
  ) {
    const payload = {
      sub: userId,
      username,
      roles: roleIds,
      tv: tokenVersion,
    };

    const jwtSecret = this.configService.get<string>('JWT_SECRET');
    const jwtRefreshSecret = this.configService.get<string>('JWT_REFRESH_SECRET');

    if (!jwtSecret) {
      throw new Error('JWT_SECRET environment variable is required');
    }
    if (jwtSecret.length < 32) {
      throw new Error('JWT_SECRET must be at least 32 characters long');
    }
    if (!jwtRefreshSecret) {
      throw new Error('JWT_REFRESH_SECRET environment variable is required');
    }
    if (jwtRefreshSecret.length < 32) {
      throw new Error('JWT_REFRESH_SECRET must be at least 32 characters long');
    }
    if (jwtSecret === jwtRefreshSecret) {
      throw new Error('JWT_SECRET and JWT_REFRESH_SECRET must be different');
    }

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, {
        secret: jwtSecret,
        expiresIn: this.configService.get<string>('JWT_EXPIRATION', '15m') as any,
      }),
      this.jwtService.signAsync(payload, {
        secret: jwtRefreshSecret,
        expiresIn: this.configService.get<string>(
          'JWT_REFRESH_EXPIRATION',
          '7d',
        ) as any,
      }),
    ]);

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
    };
  }

  async updateRefreshTokenHash(userId: number, refreshToken: string | null) {
    if (refreshToken) {
      const hash = await bcrypt.hash(refreshToken, await bcrypt.genSalt());
      await this.usersService.updateRefreshToken(userId, hash);
    } else {
      await this.usersService.updateRefreshToken(userId, null);
    }
  }

  async login(user: any, ip?: string) {
    const roleIds: number[] = user.roles ? user.roles.map((role: any) => role.id) : [];
    const tokenVersion = user.tokenVersion ?? 0;

    const tokens = await this.getTokens(user.id, user.username, roleIds, tokenVersion);
    await this.updateRefreshTokenHash(user.id, tokens.refresh_token);

    await this.auditService.log({
      actorId: user.id,
      actorUsername: user.username,
      action: 'login',
      subject: 'Auth',
      ip,
      success: true,
    });

    return {
      ...tokens,
      user: this.toUserPayload(user),
    };
  }

  private toUserPayload(user: any) {
    return {
      id: user.id,
      username: user.username,
      name: user.name,
      mustChangePassword: !!user.mustChangePassword,
      roles: user.roles
        ? user.roles.map((role: any) => ({
            id: role.id,
            name: role.name,
            permissions: role.permissions
              ? role.permissions.map((permission: any) => ({
                  action: permission.action,
                  subject: permission.subject,
                  inverted: permission.inverted,
                  conditions: permission.conditions,
                }))
              : [],
          }))
        : [],
    };
  }

  async refreshTokens(refreshToken: string, ip?: string) {
    const jwtRefreshSecret = this.configService.get<string>('JWT_REFRESH_SECRET');
    if (!jwtRefreshSecret) {
      throw new Error('JWT_REFRESH_SECRET environment variable is required');
    }
    if (jwtRefreshSecret.length < 32) {
      throw new Error('JWT_REFRESH_SECRET must be at least 32 characters long');
    }
    if (!refreshToken) {
      throw new ForbiddenException('Refresh Token is missing');
    }

    let payload: any;
    try {
      payload = await this.jwtService.verifyAsync(refreshToken, {
        secret: jwtRefreshSecret,
      });
    } catch {
      throw new ForbiddenException('Refresh Token is invalid or expired');
    }

    const userId = payload?.sub;
    if (!userId) {
      throw new ForbiddenException('Refresh Token is invalid or expired');
    }

    const user = await this.usersService.findByIdWithRoles(userId);
    if (!user || !user.refreshToken) {
      throw new ForbiddenException('Access Denied');
    }
    if (!user.isActive) {
      throw new ForbiddenException('Tài khoản đã bị khóa');
    }
    if ((payload?.tv ?? 0) !== (user.tokenVersion ?? 0)) {
      throw new ForbiddenException('Refresh Token is revoked');
    }

    const refreshTokenMatches = await bcrypt.compare(refreshToken, user.refreshToken);
    if (!refreshTokenMatches) {
      // Reused old token (rotation already replaced the hash) -> revoke the chain.
      await this.usersService.bumpTokenVersion(user.id);
      await this.updateRefreshTokenHash(user.id, null);
      await this.auditService.log({
        actorId: user.id,
        actorUsername: user.username,
        action: 'refresh-reuse',
        subject: 'Auth',
        success: false,
        ip,
      });
      throw new ForbiddenException('Access Denied');
    }

    const fullUser = await this.usersService.findByUsername(user.username);
    if (!fullUser) {
      throw new ForbiddenException('User not found');
    }
    const roleIds = fullUser.roles ? fullUser.roles.map((role: any) => role.id) : [];

    const tokens = await this.getTokens(
      user.id,
      user.username,
      roleIds,
      user.tokenVersion ?? 0,
    );
    await this.updateRefreshTokenHash(user.id, tokens.refresh_token);

    return tokens;
  }

  decodeToken(token: string) {
    return this.jwtService.decode(token) as any;
  }

  async logout(refreshToken?: string, ip?: string) {
    if (!refreshToken) return;
    const jwtRefreshSecret = this.configService.get<string>('JWT_REFRESH_SECRET');
    if (!jwtRefreshSecret) return;

    try {
      // Verify the refresh token instead of relying on the access token:
      // the access token may already be expired while refresh is still alive.
      const payload = await this.jwtService.verifyAsync(refreshToken, {
        secret: jwtRefreshSecret,
      });
      if (payload?.sub) {
        await this.updateRefreshTokenHash(payload.sub, null);
        await this.usersService.bumpTokenVersion(payload.sub);
        await this.auditService.log({
          actorId: payload.sub,
          actorUsername: payload.username,
          action: 'logout',
          subject: 'Auth',
          ip,
          success: true,
        });
      }
    } catch {
      // Expired/invalid token: there is no session left to revoke.
    }
  }

  async changePassword(
    userId: number,
    currentPassword: string,
    newPassword: string,
    ip?: string,
  ) {
    const user = await this.usersService.findAuthUserById(userId);
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    if (!user.isActive) {
      throw new UnauthorizedException('Tài khoản của bạn đã bị khóa');
    }

    const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.password);
    if (!isCurrentPasswordValid) {
      throw new BadRequestException('Mật khẩu hiện tại không chính xác');
    }

    if (currentPassword === newPassword) {
      throw new BadRequestException('Mật khẩu mới phải khác mật khẩu hiện tại');
    }

    await this.usersService.updatePassword(userId, newPassword, false);

    // Changing the password revokes every old session (tokenVersion bumped),
    // but re-issue tokens for the current session so the user stays signed in.
    const freshUser = await this.usersService.findByUsername(user.username);
    if (!freshUser) {
      throw new UnauthorizedException('User not found');
    }
    const roleIds = freshUser.roles ? freshUser.roles.map((role: any) => role.id) : [];
    const tokens = await this.getTokens(
      userId,
      freshUser.username,
      roleIds,
      freshUser.tokenVersion ?? 0,
    );
    await this.updateRefreshTokenHash(userId, tokens.refresh_token);

    await this.auditService.log({
      actorId: userId,
      actorUsername: user.username,
      action: 'change-password',
      subject: 'Auth',
      ip,
      success: true,
    });

    return {
      ...tokens,
      message: 'Đổi mật khẩu thành công',
      user: this.toUserPayload(freshUser),
    };
  }
}
