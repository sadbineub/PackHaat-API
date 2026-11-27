import { Logger } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { readEnvironment } from './config/environment.js';
import { createApp } from './create-app.js';

async function bootstrap(): Promise<void> {
  if (existsSync('.env')) {
    loadEnvFile();
  }
  const config = readEnvironment(process.env);
  const app = await createApp(config, { abortOnError: false });
  try {
    await app.listen(config.port);
  } catch (error) {
    await app.close();
    throw error;
  }
}

bootstrap().catch((error: unknown) => {
  const message =
    error instanceof Error ? error.message : 'Unknown startup error';
  Logger.error(message, 'Bootstrap');
  process.exitCode = 1;
});
