/**
 * Fail-fast environment validation at boot instead of vague runtime errors.
 * Returns the validated config for ConfigModule to use.
 */
export function validateEnv(config: Record<string, unknown>): Record<string, unknown> {
  const required = ['DATABASE_URL', 'JWT_SECRET', 'JWT_REFRESH_SECRET'];
  const missing = required.filter((key) => !config[key]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  const jwtSecret = String(config.JWT_SECRET);
  const jwtRefreshSecret = String(config.JWT_REFRESH_SECRET);
  if (jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters long');
  }
  if (jwtRefreshSecret.length < 32) {
    throw new Error('JWT_REFRESH_SECRET must be at least 32 characters long');
  }
  if (jwtSecret === jwtRefreshSecret) {
    throw new Error('JWT_SECRET and JWT_REFRESH_SECRET must be different');
  }

  const port = Number(config.PORT ?? 4000);
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error('PORT is invalid');
  }

  const nodeEnv = String(config.NODE_ENV || 'development');
  const isProduction = nodeEnv === 'production';

  const corsOrigins = String(config.CORS_ORIGINS || '');
  if (
    corsOrigins
      .split(',')
      .map((o) => o.trim())
      .includes('*')
  ) {
    throw new Error("CORS_ORIGINS must not contain '*' when credentials are enabled");
  }

  if (isProduction) {
    if (config.COOKIE_SECURE !== 'true') {
      throw new Error('Production requires COOKIE_SECURE=true (cookies only over HTTPS)');
    }
    if (!corsOrigins.trim()) {
      throw new Error('Production requires CORS_ORIGINS (comma-separated origin list)');
    }
  }

  return config;
}
