import { Module, type DynamicModule } from '@nestjs/common';
import { PrismaService } from './prisma.service.js';

@Module({})
export class PrismaModule {
  static register(databaseUrl?: string): DynamicModule {
    return {
      module: PrismaModule,
      global: true,
      providers: [
        {
          provide: PrismaService,
          useFactory: () => new PrismaService(databaseUrl),
        },
      ],
      exports: [PrismaService],
    };
  }
}
