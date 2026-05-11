import 'dotenv/config';
import path from 'path';
import { createApp } from './app';
import { logger } from './lib/logger';
import { getPool, runMigrations } from './db/client';
import { TelemetryRepository, InMemoryTelemetryRepository } from './repositories/telemetryRepository';
import { PostgresTelemetryRepository } from './repositories/postgresTelemetryRepository';
import { TelemetryService } from './services/telemetryService';
import { startFileWatcher } from './watcher/fileWatcher';

const PORT = parseInt(process.env.PORT ?? '3000', 10);

// ---------------------------------------------------------------------------
// Composition root — the only place in the application that calls `new`.
// Every dependency is built here and injected downward; nothing wires itself.
// ---------------------------------------------------------------------------

function buildRepository(): TelemetryRepository {
  if (process.env.DATABASE_URL) {
    return new PostgresTelemetryRepository(getPool());
  }
  return new InMemoryTelemetryRepository();
}

async function main(): Promise<void> {
  if (process.env.DATABASE_URL) {
    await runMigrations(getPool());
  }

  const repository = buildRepository();
  const service = new TelemetryService(repository);

  const app = createApp(service);
  app.listen(PORT, () => {
    logger.info('Drone telemetry API started', { port: PORT, env: process.env.NODE_ENV });
  });

  const inboxDir = path.resolve(process.env.INBOX_DIR ?? 'data/inbox');
  startFileWatcher(service, inboxDir);
}

main().catch((err: Error) => {
  logger.error('Failed to start server', { message: err.message, stack: err.stack });
  process.exit(1);
});
