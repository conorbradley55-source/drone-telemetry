import { randomUUID } from 'crypto';
import { StoredTelemetryRecord, TelemetryRecord } from '../types/telemetry';

// ---------------------------------------------------------------------------
// Write interface — what the ingestion service needs
// ---------------------------------------------------------------------------

export interface TelemetryWriteRepository {
  saveMany(records: TelemetryRecord[]): Promise<StoredTelemetryRecord[]>;
}

// ---------------------------------------------------------------------------
// Read interface — what future GET-endpoint services will depend on
// ---------------------------------------------------------------------------

export interface TelemetryReadRepository {
  findById(id: string): Promise<StoredTelemetryRecord | null>;
  findByDroneId(droneId: string): Promise<StoredTelemetryRecord[]>;
}

// ---------------------------------------------------------------------------
// Combined interface — both implementations satisfy it;
// the composition root can treat them as a single object
// ---------------------------------------------------------------------------

export type TelemetryRepository = TelemetryWriteRepository & TelemetryReadRepository;

// ---------------------------------------------------------------------------
// In-memory implementation
// ---------------------------------------------------------------------------

export class InMemoryTelemetryRepository implements TelemetryRepository {
  private readonly store = new Map<string, StoredTelemetryRecord>();

  private save(record: TelemetryRecord): StoredTelemetryRecord {
    const stored: StoredTelemetryRecord = {
      ...record,
      id: randomUUID(),
      receivedAt: new Date().toISOString(),
    };
    this.store.set(stored.id, stored);
    return stored;
  }

  async saveMany(records: TelemetryRecord[]): Promise<StoredTelemetryRecord[]> {
    return records.map((r) => this.save(r));
  }

  async findById(id: string): Promise<StoredTelemetryRecord | null> {
    return this.store.get(id) ?? null;
  }

  async findByDroneId(droneId: string): Promise<StoredTelemetryRecord[]> {
    return Array.from(this.store.values()).filter((r) => r.droneId === droneId);
  }
}
