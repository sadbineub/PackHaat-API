import {
  createParamDecorator,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AuthService, type AuthPrincipal } from './auth-service.js';

const publicKey = Symbol('public');
const rolesKey = Symbol('roles');
const permissionsKey = Symbol('permissions');
export const Public = () => SetMetadata(publicKey, true);
export const Roles = (...roles: string[]) => SetMetadata(rolesKey, roles);
export const Permissions = (...permissions: string[]) =>
  SetMetadata(permissionsKey, permissions);

type AuthRequest = Request & { principal?: AuthPrincipal };
function requestOf(context: ExecutionContext): AuthRequest {
  return context.switchToHttp().getRequest<AuthRequest>();
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthPrincipal => {
    const principal = requestOf(context).principal;
    if (!principal) throw new UnauthorizedException();
    return principal;
  },
);

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly service: AuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (
      this.reflector.getAllAndOverride<boolean>(publicKey, [
        context.getHandler(),
        context.getClass(),
      ])
    )
      return true;
    const request = requestOf(context);
    const authorization = request.headers.authorization;
    const match =
      authorization && authorization.length <= 2048
        ? /^Bearer ([A-Za-z0-9_.-]+)$/i.exec(authorization)
        : null;
    if (!match) throw new UnauthorizedException();
    request.principal = await this.service.authenticate(match[1]);
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndMerge<string[]>(rolesKey, [
      context.getHandler(),
      context.getClass(),
    ]);
    return (
      !roles.length ||
      roles.some((role) => requestOf(context).principal?.roles.includes(role))
    );
  }
}

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const permissions = this.reflector.getAllAndMerge<string[]>(
      permissionsKey,
      [context.getHandler(), context.getClass()],
    );
    return permissions.every((permission) =>
      requestOf(context).principal?.permissions.includes(permission),
    );
  }
}

@Injectable()
export class CookieCsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (requestOf(context).get('X-PackHaat-Client') !== '1')
      throw new ForbiddenException();
    return true;
  }
}
