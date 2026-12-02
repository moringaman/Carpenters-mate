import './load-env';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import * as Sentry from '@sentry/node';
import helmet from 'helmet';
import { assertProductionEnv, corsOrigins } from './config/database';

Sentry.init({
  dsn: process.env.SENTRY_DSN || '',
  tracesSampleRate: 0.1,
  enabled: !!process.env.SENTRY_DSN,
});

async function bootstrap() {
  assertProductionEnv();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    // Stripe signs the exact bytes it sent; keep them for the webhook check
    rawBody: true,
  });

  // Behind Railway's proxy every request arrives from the proxy's address;
  // trust one hop so req.ip (and so the rate limiter) sees the real client.
  app.set('trust proxy', 1);
  app.enableShutdownHooks();

  app.use(helmet());
  app.enableCors({
    origin: corsOrigins(),
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE',
    credentials: true,
  });

  // Railway injects PORT; bind every interface so its proxy can reach us.
  await app.listen(process.env.PORT ?? 3003, '0.0.0.0');
}
bootstrap();
