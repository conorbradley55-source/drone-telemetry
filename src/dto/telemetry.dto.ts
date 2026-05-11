import { TelemetryData } from '../types/telemetry';

/**
 * Raw unvalidated payload at the HTTP/file boundary.
 * Named explicitly so callers signal they are passing unverified data,
 * not a validated domain object.
 */
export type TelemetryInputDTO = unknown;

/**
 * The API contract for a single stored telemetry record.
 * Fields are explicitly enumerated here so internal domain changes
 * cannot accidentally leak through to the response.
 */
export interface TelemetryResponseDTO {
  id: string;
  droneId: string;
  timestamp: string;
  eventType: string;
  statusCode: number;
  telemetryData: TelemetryData;
  receivedAt: string;
}

/** Top-level response body for a POST /api/v1/telemetry call. */
export interface IngestionResponseDTO {
  ingested: number;
  failed: number;
  records: TelemetryResponseDTO[];
  errors: Array<{ index: number; droneId?: string; reason: string }>;
}
