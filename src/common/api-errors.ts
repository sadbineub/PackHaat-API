import {
  Catch,
  HttpException,
  HttpStatus,
  type ArgumentsHost,
  type ExceptionFilter,
  type ValidationError,
} from '@nestjs/common';
import type { Response } from 'express';
import { Prisma } from '../generated/prisma/client.js';

const errorsByStatus: Partial<Record<number, readonly [string, string]>> = {
  400: ['BAD_REQUEST', 'Bad request'],
  401: ['UNAUTHORIZED', 'Authentication required'],
  403: ['FORBIDDEN', 'Access denied'],
  404: ['NOT_FOUND', 'Resource not found'],
  405: ['METHOD_NOT_ALLOWED', 'Method not allowed'],
  409: ['CONFLICT', 'Request conflicts with existing data'],
  413: ['PAYLOAD_TOO_LARGE', 'Request body is too large'],
  415: ['UNSUPPORTED_MEDIA_TYPE', 'Unsupported media type'],
  422: ['UNPROCESSABLE_ENTITY', 'Request could not be processed'],
  429: ['RATE_LIMIT_EXCEEDED', 'Too many requests'],
  503: ['SERVICE_UNAVAILABLE', 'Service unavailable'],
};

export interface FieldError {
  field: string;
  message: string;
}

export class ApiException extends HttpException {
  constructor(
    status: number,
    readonly errorCode: string,
    message: string,
    readonly errors?: FieldError[],
  ) {
    super(message, status);
  }
}

function validationFields(
  issues: ValidationError[],
  prefix = '',
): FieldError[] {
  return issues.flatMap((issue) => {
    const name = /^[a-zA-Z0-9_-]{1,64}$/.test(issue.property)
      ? issue.property
      : 'unknown';
    const field = prefix ? `${prefix}.${name}` : name;
    const children = validationFields(issue.children ?? [], field);
    if (!issue.constraints) return children;
    const message = issue.constraints.whitelistValidation
      ? 'Unexpected field'
      : 'Invalid value';
    return [{ field, message }, ...children];
  });
}

export function validationException(issues: ValidationError[]): ApiException {
  return new ApiException(
    400,
    'VALIDATION_ERROR',
    'Validation failed',
    validationFields(issues),
  );
}

function classify(exception: unknown): {
  status: number;
  errorCode: string;
  message: string;
  errors?: FieldError[];
} {
  if (exception instanceof ApiException) {
    return {
      status: exception.getStatus(),
      errorCode: exception.errorCode,
      message: exception.message,
      errors: exception.errors,
    };
  }

  let status: number = HttpStatus.INTERNAL_SERVER_ERROR;
  if (exception instanceof HttpException) {
    status = exception.getStatus();
  } else if (exception instanceof Prisma.PrismaClientInitializationError) {
    status = HttpStatus.SERVICE_UNAVAILABLE;
  } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
    const statuses: Record<string, number> = {
      P1001: 503,
      P1002: 503,
      P1017: 503,
      P2002: 409,
      P2003: 409,
      P2024: 503,
      P2025: 404,
      P2034: 409,
    };
    status = statuses[exception.code] ?? status;
  } else if (
    exception instanceof Error &&
    'statusCode' in exception &&
    typeof exception.statusCode === 'number' &&
    [400, 413, 415].includes(exception.statusCode)
  ) {
    status = exception.statusCode;
  }

  const [errorCode, message] =
    errorsByStatus[status] ??
    (status >= 500
      ? ['INTERNAL_ERROR', 'An unexpected error occurred']
      : ['REQUEST_FAILED', 'Request failed']);
  return { status, errorCode, message };
}

export function respondWithError(response: Response, exception: unknown): void {
  if (response.headersSent) {
    response.end();
    return;
  }
  const { status, errorCode, message, errors } = classify(exception);
  response.status(status).json({
    success: false,
    message,
    errorCode,
    ...(errors && { errors }),
    requestId: response.getHeader('X-Request-Id'),
  });
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    respondWithError(host.switchToHttp().getResponse<Response>(), exception);
  }
}
