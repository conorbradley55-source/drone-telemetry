import { TelemetryService } from '../src/services/telemetryService';
import { InMemoryTelemetryRepository } from '../src/repositories/telemetryRepository';

const validRecord = {
  droneId: 'DRONE-001',
  timestamp: '2024-01-15T10:00:00.000Z',
  eventType: 'STATUS' as const,
  statusCode: 200,
  telemetryData: {
    battery: 85,
    location: { lat: 51.5, lon: -0.12, altitude: 120 },
  },
};

function makeService() {
  return new TelemetryService(new InMemoryTelemetryRepository());
}

describe('TelemetryService.ingest', () => {
  describe('single record', () => {
    it('persists a valid record and returns it with an id', async () => {
      const result = await makeService().ingest(validRecord);
      expect(result.ingested).toBe(1);
      expect(result.failed).toBe(0);
      expect(result.records[0].id).toBeDefined();
      expect(result.records[0].receivedAt).toBeDefined();
    });

    it('rejects a record missing required fields', async () => {
      const result = await makeService().ingest({ droneId: 'DRONE-001' });
      expect(result.ingested).toBe(0);
      expect(result.failed).toBe(1);
      expect(result.errors[0].reason).toMatch(/timestamp|eventType|statusCode|telemetryData/);
    });

    it('rejects an invalid timestamp', async () => {
      const result = await makeService().ingest({ ...validRecord, timestamp: 'not-a-date' });
      expect(result.failed).toBe(1);
      expect(result.errors[0].reason).toMatch(/ISO 8601/);
    });

    it('rejects battery out of range', async () => {
      const result = await makeService().ingest({
        ...validRecord,
        telemetryData: { battery: 110 },
      });
      expect(result.failed).toBe(1);
    });

    it('rejects location with lat out of range', async () => {
      const result = await makeService().ingest({
        ...validRecord,
        telemetryData: { location: { lat: 95, lon: 0, altitude: 0 } },
      });
      expect(result.failed).toBe(1);
    });

    it('rejects an empty droneId', async () => {
      const result = await makeService().ingest({ ...validRecord, droneId: '' });
      expect(result.failed).toBe(1);
    });

    it('rejects an unknown eventType', async () => {
      const result = await makeService().ingest({ ...validRecord, eventType: 'SPIN' });
      expect(result.failed).toBe(1);
    });

    it('rejects telemetryData with no fields', async () => {
      const result = await makeService().ingest({ ...validRecord, telemetryData: {} });
      expect(result.failed).toBe(1);
    });

    it('includes droneId in error when it is present but record is invalid', async () => {
      const result = await makeService().ingest({ droneId: 'DRONE-BAD', eventType: 'STATUS' });
      expect(result.errors[0].droneId).toBe('DRONE-BAD');
    });
  });

  describe('batch records', () => {
    it('ingests a valid batch', async () => {
      const batch = [validRecord, { ...validRecord, droneId: 'DRONE-002' }];
      const result = await makeService().ingest(batch);
      expect(result.ingested).toBe(2);
      expect(result.failed).toBe(0);
    });

    it('partial batch: ingests valid, rejects invalid, reports both', async () => {
      const batch = [validRecord, { garbage: true }, { ...validRecord, droneId: 'DRONE-003' }];
      const result = await makeService().ingest(batch);
      expect(result.ingested).toBe(2);
      expect(result.failed).toBe(1);
      expect(result.errors[0].index).toBe(1);
    });

    it('fully rejects a batch of invalid records', async () => {
      const result = await makeService().ingest([{ a: 1 }, { b: 2 }]);
      expect(result.ingested).toBe(0);
      expect(result.failed).toBe(2);
    });

    it('wraps a single object in a batch transparently', async () => {
      const single = await makeService().ingest(validRecord);
      const wrapped = await makeService().ingest([validRecord]);
      expect(single.ingested).toBe(wrapped.ingested);
    });
  });
});
