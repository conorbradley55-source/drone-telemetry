import { ZodError } from 'zod';
import { TelemetryRecordSchema, TelemetryRecord, StoredTelemetryRecord, IngestionResult } from '../types/telemetry';
import { TelemetryWriteRepository } from '../repositories/telemetryRepository';
import { logger } from '../lib/logger';

export class TelemetryService {
  constructor(private readonly repository: TelemetryWriteRepository) {}

  async ingest(input: unknown): Promise<IngestionResult> {
    const raw = Array.isArray(input) ? input : [input];

    const valid: TelemetryRecord[] = [];
    const errors: IngestionResult['errors'] = [];

    for (let i = 0; i < raw.length; i++) {
      const item = raw[i];
      const result = TelemetryRecordSchema.safeParse(item);

      if (result.success) {
        valid.push(result.data);
      } else {
        const droneId = extractDroneId(item);
        const reason = formatZodError(result.error);

        logger.warn('Telemetry record failed validation', { index: i, droneId, reason });
        errors.push({ index: i, droneId, reason });
      }
    }

    let stored: StoredTelemetryRecord[] = [];

    if (valid.length > 0) {
      stored = await this.repository.saveMany(valid);
      logger.info('Telemetry records persisted', {
        ingested: stored.length,
        failed: errors.length,
        droneIds: stored.map((r) => r.droneId),
      });
    }

    return {
      ingested: stored.length,
      failed: errors.length,
      errors,
      records: stored,
    };
  }
}

function extractDroneId(item: unknown): string | undefined {
  if (typeof item === 'object' && item !== null && 'droneId' in item) {
    const id = (item as Record<string, unknown>).droneId;
    return typeof id === 'string' ? id : undefined;
  }
  return undefined;
}

function formatZodError(error: ZodError): string {
  return error.issues.map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`).join('; ');
}