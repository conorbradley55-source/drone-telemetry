import { StoredTelemetryRecord, IngestionResult } from '../types/telemetry';
import { TelemetryResponseDTO, IngestionResponseDTO } from '../dto/telemetry.dto';

/**
 * Maps a persisted domain record to the API response shape.
 * Every field is listed explicitly — if the domain model gains an internal
 * field it will not appear in responses until it is added here.
 */
export function toTelemetryResponseDTO(record: StoredTelemetryRecord): TelemetryResponseDTO {
  return {
    id: record.id,
    droneId: record.droneId,
    timestamp: record.timestamp,
    eventType: record.eventType,
    statusCode: record.statusCode,
    telemetryData: record.telemetryData,
    receivedAt: record.receivedAt,
  };
}

/** Maps a service-layer ingestion result to the HTTP response body. */
export function toIngestionResponseDTO(result: IngestionResult): IngestionResponseDTO {
  return {
    ingested: result.ingested,
    failed: result.failed,
    records: result.records.map(toTelemetryResponseDTO),
    errors: result.errors,
  };
}
