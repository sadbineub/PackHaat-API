import { Module, type DynamicModule } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AccountMailer, UnconfiguredAccountMailer } from './account-mailer.js';
import { AdminController } from './admin-controller.js';
import { AdminService } from './admin-service.js';
import { AuthController } from './auth-controller.js';
import { AccessTokens } from './auth-crypto.js';
import {
  CookieCsrfGuard,
  JwtAuthGuard,
  PermissionsGuard,
  RolesGuard,
} from './auth-guards.js';
import { AuthService } from './auth-service.js';
import { AUTH_SETTINGS, type AuthSettings } from './auth-settings.js';

@Module({})
export class AuthModule {
  static register(settings: AuthSettings): DynamicModule {
    return {
      module: AuthModule,
      controllers: [AuthController, AdminController],
      providers: [
        { provide: AUTH_SETTINGS, useValue: settings },
        { provide: AccountMailer, useClass: UnconfiguredAccountMailer },
        AccessTokens,
        AuthService,
        AdminService,
        CookieCsrfGuard,
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
        { provide: APP_GUARD, useClass: PermissionsGuard },
      ],
    };
  }
}
