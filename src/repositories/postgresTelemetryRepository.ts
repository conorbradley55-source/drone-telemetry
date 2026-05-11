import { Pool, PoolClient } from 'pg';
import { StoredTelemetryRecord, TelemetryData, TelemetryRecord } from '../types/telemetry';
import { TelemetryRepository } from './telemetryRepository';

interface DbRow {
  id: string;
  drone_id: string;
  timestamp: Date;
  event_type: string;
  status_code: number;
  telemetry_data: TelemetryData;
  received_at: Date;
}

const INSERT_SQL = `
  INSERT INTO telemetry_records (drone_id, timestamp, event_type, status_code, telemetry_data)
  VALUES ($1, $2, $3, $4, $5)
  RETURNING id, drone_id, timestamp, event_type, status_code, telemetry_data, received_at
`;

function toParams(r: TelemetryRecord): unknown[] {
  return [r.droneId, r.timestamp, r.eventType, r.statusCode, r.telemetryData];
}

function mapRow(row: DbRow): StoredTelemetryRecord {
  return {
    id: row.id,
    droneId: row.drone_id,
    timestamp: row.timestamp.toISOString(),
    eventType: row.event_type as StoredTelemetryRecord['eventType'],
    statusCode: row.status_code,
    telemetryData: row.telemetry_data,
    receivedAt: row.received_at.toISOString(),
  };
}

export class PostgresTelemetryRepository implements TelemetryRepository {
  constructor(private readonly pool: Pool) {}

  async saveMany(records: TelemetryRecord[]): Promise<StoredTelemetryRecord[]> {
    if (records.length === 0) return [];

    const client: PoolClient = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const stored: StoredTelemetryRecord[] = [];
      for (const record of records) {
        const result = await client.query<DbRow>(INSERT_SQL, toParams(record));
        stored.push(mapRow(result.rows[0]));
      }
      await client.query('COMMIT');
      return stored;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async findById(id: string): Promise<StoredTelemetryRecord | null> {
    const result = await this.pool.query<DbRow>(
      'SELECT id, drone_id, timestamp, event_type, status_code, telemetry_data, received_at FROM telemetry_records WHERE id = $1',
      [id],
    );
    return result.rows[0] ? mapRow(result.rows[0]) : null;
  }

  async findByDroneId(droneId: string): Promise<StoredTelemetryRecord[]> {
    const result = await this.pool.query<DbRow>(
      'SELECT id, drone_id, timestamp, event_type, status_code, telemetry_data, received_at FROM telemetry_records WHERE drone_id = $1 ORDER BY timestamp ASC',
      [droneId],
    );
    return result.rows.map(mapRow);
  }
}
