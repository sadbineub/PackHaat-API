import { Module, type DynamicModule } from '@nestjs/common';
import { PrismaModule } from './database/prisma/prisma.module.js';
import type { Environment } from './config/environment.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { VendorsModule } from './modules/vendors/vendors.module.js';

@Module({ imports: [HealthModule] })
export class AppModule {
  static register(config: Environment): DynamicModule {
    return {
      module: AppModule,
      imports: [
        PrismaModule.register(config.databaseUrl),
        AuthModule.register(config.auth),
        VendorsModule,
      ],
    };
  }
}
