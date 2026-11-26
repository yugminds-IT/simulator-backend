import 'dotenv/config';
import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';

function checkEnv() {
  const { YUGMINDS_DATABASE_URL: ym, SIM_DATABASE_URL: sim, SIM_JWT_SECRET: secret } = process.env;
  if (!ym || !sim) throw new Error('Set YUGMINDS_DATABASE_URL and SIM_DATABASE_URL (see .env.example)');
  if (ym === sim) throw new Error('SIM_DATABASE_URL must be a separate database, never the Yugminds one');
  if (!secret || secret.length < 32) throw new Error('SIM_JWT_SECRET must be at least 32 characters');
}

async function bootstrap() {
  checkEnv();
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  // behind Traefik/nginx on the VPS: trust only private-network proxies, so the rate limit sees each visitor's IP (not the proxy's) and nobody can spoof it from outside
  app.getHttpAdapter().getInstance().set('trust proxy', 'loopback, linklocal, uniquelocal');
  app.use(helmet(), cookieParser());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  await app.listen(process.env.PORT ?? 3100);
}
bootstrap();
