import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../../generated/prisma/client.js';

@Injectable()
export class PrismaService implements OnApplicationShutdown {
  private readonly prisma?: PrismaClient;
  private readinessCheck?: Promise<void>;

  constructor(databaseUrl?: string) {
    if (databaseUrl) {
      const url = new URL(databaseUrl);
      for (const [option, value] of Object.entries({
        connectionLimit: '5',
        minimumIdle: '0',
        connectTimeout: '1000',
        acquireTimeout: '2000',
        socketTimeout: '2000',
      })) {
        if (!url.searchParams.has(option)) {
          url.searchParams.set(option, value);
        }
      }
      this.prisma = new PrismaClient({ adapter: new PrismaMariaDb(url.href) });
    }
  }

  get client(): PrismaClient {
    if (!this.prisma) {
      throw new Error('Database connection is not configured.');
    }
    return this.prisma;
  }

  get configured(): boolean {
    return this.prisma !== undefined;
  }

  async checkConnection(): Promise<void> {
    // Concurrent probes share one round trip to the database.
    this.readinessCheck ??= this.client.$queryRaw`SELECT 1`
      .then(() => undefined)
      .finally(() => {
        this.readinessCheck = undefined;
      });
    await this.readinessCheck;
  }

  async onApplicationShutdown(): Promise<void> {
    await this.prisma?.$disconnect();
  }
}
