import { NestFactory, Reflector } from '@nestjs/core';
import { ClassSerializerInterceptor, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api');

  app.use(
    helmet({
      contentSecurityPolicy:
        process.env.NODE_ENV === 'production'
          ? {
              directives: {
                defaultSrc: ["'self'"],
                styleSrc: ["'self'", "'unsafe-inline'"],
                scriptSrc: ["'self'"],
                imgSrc: ["'self'", 'data:', 'https:'],
                connectSrc: ["'self'"],
                fontSrc: ["'self'"],
                objectSrc: ["'none'"],
                mediaSrc: ["'self'"],
                frameSrc: ["'none'"],
              },
            }
          : false,
    }),
  );

  app.use(cookieParser());

  // Trust the proxy (nginx/LB) so Secure cookies + throttle IPs are correct
  // when deployed behind one. Only enable when TRUST_PROXY=true; by default we
  // do NOT trust X-Forwarded-For (an attacker could spoof it to bypass login
  // brute-force limits).
  if (process.env.TRUST_PROXY === 'true') {
    (app.getHttpAdapter().getInstance() as any)?.set?.('trust proxy', 1);
  }

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalInterceptors(new ClassSerializerInterceptor(app.get(Reflector)));

  const corsOrigins =
    process.env.NODE_ENV === 'production'
      ? process.env.CORS_ORIGINS
        ? process.env.CORS_ORIGINS.split(',')
        : []
      : ['http://localhost:3000', 'http://localhost:3001'];

  if (process.env.NODE_ENV === 'production' && corsOrigins.length === 0) {
    console.warn('WARNING: CORS_ORIGINS not set in production. No origins allowed.');
  }

  app.enableCors({
    origin: corsOrigins,
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true,
    allowedHeaders: 'Content-Type,Authorization,X-CSRF-Token',
  });

  const host =
    process.env.NODE_ENV === 'production' ? process.env.HOST || '127.0.0.1' : '0.0.0.0';

  await app.listen(process.env.PORT || 4000, host);
}

void bootstrap();
