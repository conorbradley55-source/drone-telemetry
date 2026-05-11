import { toTelemetryResponseDTO, toIngestionResponseDTO } from '../src/mappers/telemetry.mapper';
import { StoredTelemetryRecord, IngestionResult } from '../src/types/telemetry';

const storedRecord: StoredTelemetryRecord = {
  id: 'abc-123',
  droneId: 'DRONE-001',
  timestamp: '2024-06-01T08:00:00.000Z',
  eventType: 'STATUS',
  statusCode: 0,
  telemetryData: { battery: 85 },
  receivedAt: '2024-06-01T08:00:01.000Z',
};

describe('toTelemetryResponseDTO', () => {
  it('maps all fields to the response shape', () => {
    const dto = toTelemetryResponseDTO(storedRecord);
    expect(dto.id).toBe('abc-123');
    expect(dto.droneId).toBe('DRONE-001');
    expect(dto.timestamp).toBe('2024-06-01T08:00:00.000Z');
    expect(dto.eventType).toBe('STATUS');
    expect(dto.statusCode).toBe(0);
    expect(dto.telemetryData).toEqual({ battery: 85 });
    expect(dto.receivedAt).toBe('2024-06-01T08:00:01.000Z');
  });

  it('does not expose fields beyond the declared DTO shape', () => {
    const dto = toTelemetryResponseDTO(storedRecord);
    // Only these 7 keys should be present — no internal fields can leak through
    expect(Object.keys(dto).sort()).toEqual(
      ['droneId', 'eventType', 'id', 'receivedAt', 'statusCode', 'telemetryData', 'timestamp'].sort(),
    );
  });
});

describe('toIngestionResponseDTO', () => {
  it('maps counts and maps each record through toTelemetryResponseDTO', () => {
    const result: IngestionResult = {
      ingested: 1,
      failed: 1,
      records: [storedRecord],
      errors: [{ index: 1, droneId: 'DRONE-BAD', reason: 'timestamp: invalid' }],
    };

    const dto = toIngestionResponseDTO(result);
    expect(dto.ingested).toBe(1);
    expect(dto.failed).toBe(1);
    expect(dto.records).toHaveLength(1);
    expect(dto.records[0].id).toBe('abc-123');
    expect(dto.errors[0].index).toBe(1);
    expect(dto.errors[0].droneId).toBe('DRONE-BAD');
    expect(dto.errors[0].reason).toBe('timestamp: invalid');
  });

  it('returns empty arrays when nothing was ingested or failed', () => {
    const result: IngestionResult = { ingested: 0, failed: 0, records: [], errors: [] };
    const dto = toIngestionResponseDTO(result);
    expect(dto.records).toHaveLength(0);
    expect(dto.errors).toHaveLength(0);
  });
});
