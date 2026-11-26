import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './jwt-auth.guard';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { AllowWhenMustChangePassword } from '../common/decorators/allow-when-must-change-password.decorator';
import {
  CSRF_COOKIE_NAME,
  generateCsrfToken,
} from '../common/guards/csrf.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private get isSecureCookie(): boolean {
    return process.env.COOKIE_SECURE === 'true';
  }

  private cookieOptions(maxAge: number) {
    return {
      httpOnly: true,
      secure: this.isSecureCookie,
      sameSite: 'lax' as const,
      path: '/',
      maxAge,
    };
  }

  private csrfCookieOptions(maxAge: number) {
    return {
      // Not httpOnly: the FE must read it to send X-CSRF-Token (double submit).
      httpOnly: false,
      secure: this.isSecureCookie,
      sameSite: 'lax' as const,
      path: '/',
      maxAge,
    };
  }

  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('login')
  async login(
    @Body() body: LoginDto,
    @Req() req: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    const user = await this.authService.validateUser(
      body.username,
      body.password,
      req.ip,
    );
    const tokens = await this.authService.login(user, req.ip);

    res.cookie(
      'access_token',
      tokens.access_token,
      this.cookieOptions(15 * 60 * 1000),
    );
    res.cookie(
      'refresh_token',
      tokens.refresh_token,
      this.cookieOptions(7 * 24 * 60 * 60 * 1000),
    );
    res.cookie(
      CSRF_COOKIE_NAME,
      generateCsrfToken(),
      this.csrfCookieOptions(7 * 24 * 60 * 60 * 1000),
    );

    return { user: tokens.user };
  }

  @UseGuards(JwtAuthGuard)
  @AllowWhenMustChangePassword()
  @Get('profile')
  getProfile(@Req() req: any) {
    return req.user;
  }

  @UseGuards(JwtAuthGuard)
  @AllowWhenMustChangePassword()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('change-password')
  async changePassword(
    @Req() req: any,
    @Body() body: ChangePasswordDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.authService.changePassword(
      req.user.id,
      body.currentPassword,
      body.newPassword,
      req.ip,
    );

    res.cookie(
      'access_token',
      result.access_token,
      this.cookieOptions(15 * 60 * 1000),
    );
    res.cookie(
      'refresh_token',
      result.refresh_token,
      this.cookieOptions(7 * 24 * 60 * 60 * 1000),
    );

    return { message: result.message, user: result.user };
  }

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @HttpCode(HttpStatus.OK)
  @Post('refresh')
  async refreshTokens(
    @Req() req: any,
    @Res({ passthrough: true }) res: Response,
  ) {
    const refreshToken = req.cookies?.refresh_token;
    if (!refreshToken) {
      throw new ForbiddenException('Refresh Token is missing');
    }
    const tokens = await this.authService.refreshTokens(refreshToken, req.ip);

    res.cookie(
      'access_token',
      tokens.access_token,
      this.cookieOptions(15 * 60 * 1000),
    );
    res.cookie(
      'refresh_token',
      tokens.refresh_token,
      this.cookieOptions(7 * 24 * 60 * 60 * 1000),
    );
    res.cookie(
      CSRF_COOKIE_NAME,
      generateCsrfToken(),
      this.csrfCookieOptions(7 * 24 * 60 * 60 * 1000),
    );

    return { success: true };
  }

  @AllowWhenMustChangePassword()
  @HttpCode(HttpStatus.OK)
  @Post('logout')
  async logout(@Req() req: any, @Res({ passthrough: true }) res: Response) {
    // Do not require a valid access token: if it expired but refresh is alive
    // we still must revoke the refresh token in the DB.
    await this.authService.logout(req.cookies?.refresh_token, req.ip);

    const clearOpts = {
      httpOnly: true,
      secure: this.isSecureCookie,
      sameSite: 'lax' as const,
      path: '/',
    };
    res.clearCookie('access_token', clearOpts);
    res.clearCookie('refresh_token', clearOpts);
    res.clearCookie(CSRF_COOKIE_NAME, { ...clearOpts, httpOnly: false });

    return { message: 'Logged out successfully' };
  }

  @UseGuards(JwtAuthGuard)
  @AllowWhenMustChangePassword()
  @Get('debug')
  async debugToken(@Req() req: any) {
    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException('Not available in production');
    }
    const token =
      req.cookies.access_token || req.headers.authorization?.split(' ')[1];
    if (!token) {
      return { error: 'No token found' };
    }
    const decoded = this.authService.decodeToken(token);
    const now = Math.floor(Date.now() / 1000);
    return {
      payload: decoded,
      serverTime: now,
      expiresInSeconds: decoded.exp - now,
      totalLifeTimeSeconds: decoded.exp - decoded.iat,
    };
  }
}
