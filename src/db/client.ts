import { Pool } from 'pg';
import { logger } from '../lib/logger';

let pool: Pool | null = null;

export function getPool(): Pool {
  if (!pool) {
    pool = new Pool({ connectionString: process.env.DATABASE_URL });
  }
  return pool;
}

export async function runMigrations(p: Pool): Promise<void> {
  logger.info('Running database migrations');
  await p.query(`
    CREATE TABLE IF NOT EXISTS telemetry_records (
      id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
      drone_id       VARCHAR(64) NOT NULL,
      timestamp      TIMESTAMPTZ NOT NULL,
      event_type     VARCHAR(20) NOT NULL,
      status_code    INTEGER     NOT NULL,
      telemetry_data JSONB       NOT NULL,
      received_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_tel_drone_id   ON telemetry_records(drone_id);
    CREATE INDEX IF NOT EXISTS idx_tel_timestamp  ON telemetry_records(timestamp);
    CREATE INDEX IF NOT EXISTS idx_tel_event_type ON telemetry_records(event_type);
  `);
  logger.info('Migrations complete');
}
