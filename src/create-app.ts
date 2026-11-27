import 'reflect-metadata';
import {
  ConsoleLogger,
  HttpStatus,
  ValidationPipe,
  VersioningType,
  type LoggerService,
  type LogLevel,
  type NestApplicationOptions,
} from '@nestjs/common';
import { NestFactory, Reflector } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import {
  ApiException,
  ApiExceptionFilter,
  respondWithError,
  validationException,
} from './common/api-errors.js';
import { ApiResponseInterceptor } from './common/api-response.js';
import { requestTracing } from './common/request-tracing.js';
import type { Environment } from './config/environment.js';

const logLevels: Record<Environment['logLevel'], LogLevel[]> = {
  debug: ['debug', 'log', 'warn', 'error', 'fatal'],
  info: ['log', 'warn', 'error', 'fatal'],
  warn: ['warn', 'error', 'fatal'],
  error: ['error', 'fatal'],
};

export async function createApp(
  config: Environment,
  options?: NestApplicationOptions,
) {
  const configuredLogger = options?.logger;
  const logger =
    configuredLogger === undefined || Array.isArray(configuredLogger)
      ? new ConsoleLogger({
          json: true,
          logLevels: configuredLogger ?? logLevels[config.logLevel],
        })
      : configuredLogger;
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule.register(config),
    { ...options, logger, bodyParser: false },
  );
  configureApp(app, config, logger);
  return app;
}

export function configureApp(
  app: NestExpressApplication,
  config: Environment,
  logger: LoggerService | false,
): void {
  app.use(requestTracing(logger));
  app.use(helmet());
  if (config.corsOrigins.length > 0) {
    app.enableCors({
      origin: config.corsOrigins,
      credentials: true,
      exposedHeaders: [
        'X-Request-Id',
        'RateLimit',
        'RateLimit-Policy',
        'Retry-After',
      ],
    });
  }
  app.use(
    '/api',
    rateLimit({
      windowMs: config.rateLimitWindowMs,
      limit: config.rateLimitMax,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      skip: (request) =>
        ['GET', 'HEAD'].includes(request.method) &&
        /^\/v1\/health\/(live|ready)\/?$/i.test(request.path),
      handler: (_request, response) =>
        respondWithError(
          response,
          new ApiException(
            HttpStatus.TOO_MANY_REQUESTS,
            'RATE_LIMIT_EXCEEDED',
            'Too many requests',
          ),
        ),
    }),
  );
  app.use(
    '/api/v1/auth',
    rateLimit({
      windowMs: 60_000,
      limit: config.auth.rateLimitMax,
      skip: (request) => request.method !== 'POST',
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler: (_request, response) =>
        respondWithError(
          response,
          new ApiException(
            HttpStatus.TOO_MANY_REQUESTS,
            'RATE_LIMIT_EXCEEDED',
            'Too many requests',
          ),
        ),
    }),
  );
  app.use(express.json({ limit: config.bodyLimitBytes }));
  app.use(
    express.urlencoded({
      limit: config.bodyLimitBytes,
      extended: false,
      parameterLimit: 100,
    }),
  );
  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true,
      forbidUnknownValues: true,
      validationError: { target: false, value: false },
      exceptionFactory: validationException,
    }),
  );
  app.useGlobalFilters(new ApiExceptionFilter());
  app.useGlobalInterceptors(new ApiResponseInterceptor(app.get(Reflector)));
  app.enableShutdownHooks();

  if (config.swaggerEnabled) {
    const swagger = new DocumentBuilder()
      .setTitle('PackHaat API')
      .setVersion('1')
      .addBearerAuth()
      .build();
    SwaggerModule.setup(
      'docs',
      app,
      () => SwaggerModule.createDocument(app, swagger),
      {
        jsonDocumentUrl: 'docs/openapi.json',
        raw: ['json'],
      },
    );
  }
}
