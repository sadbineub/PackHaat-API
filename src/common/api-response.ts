import {
  SetMetadata,
  StreamableFile,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';
import { map } from 'rxjs';

const RAW_RESPONSE = Symbol('rawResponse');
export const RawResponse = () => SetMetadata(RAW_RESPONSE, true);

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export class ApiSuccess<T> {
  readonly success = true;

  constructor(
    readonly data: T,
    readonly message = 'Request successful',
    readonly meta?: PaginationMeta,
  ) {}
}

export class ApiResponseInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler<unknown>) {
    if (
      this.reflector.getAllAndOverride<boolean>(RAW_RESPONSE, [
        context.getHandler(),
        context.getClass(),
      ])
    ) {
      return next.handle();
    }

    const response = context.switchToHttp().getResponse<Response>();
    return next.handle().pipe(
      map((data: unknown) => {
        if (
          response.statusCode === 204 ||
          response.headersSent ||
          data instanceof StreamableFile ||
          data instanceof ApiSuccess
        ) {
          return data;
        }
        return new ApiSuccess(data ?? null);
      }),
    );
  }
}
