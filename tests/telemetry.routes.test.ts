import request from 'supertest';
import { createApp } from '../src/app';
import { TelemetryService } from '../src/services/telemetryService';
import { InMemoryTelemetryRepository } from '../src/repositories/telemetryRepository';

const app = createApp(new TelemetryService(new InMemoryTelemetryRepository()));

const validRecord = {
  droneId: 'DRONE-001',
  timestamp: '2024-01-15T10:00:00.000Z',
  eventType: 'STATUS',
  statusCode: 200,
  telemetryData: { battery: 85 },
};

describe('POST /api/v1/telemetry', () => {
  describe('single record', () => {
    it('returns 201 for a valid record', async () => {
      const res = await request(app).post('/api/v1/telemetry').send(validRecord);
      expect(res.status).toBe(201);
      expect(res.body.ingested).toBe(1);
      expect(res.body.failed).toBe(0);
      expect(res.body.records[0].id).toBeDefined();
    });

    it('returns 422 when the single record is invalid', async () => {
      const res = await request(app).post('/api/v1/telemetry').send({ garbage: true });
      expect(res.status).toBe(422);
      expect(res.body.ingested).toBe(0);
      expect(res.body.failed).toBe(1);
      expect(res.body.errors[0].reason).toBeDefined();
    });

    it('returns 400 for an empty body', async () => {
      const res = await request(app)
        .post('/api/v1/telemetry')
        .set('Content-Type', 'application/json')
        .send('{}');
      expect(res.status).toBe(400);
    });
  });

  describe('batch records', () => {
    it('returns 201 when all records in a batch are valid', async () => {
      const batch = [validRecord, { ...validRecord, droneId: 'DRONE-002' }];
      const res = await request(app).post('/api/v1/telemetry').send(batch);
      expect(res.status).toBe(201);
      expect(res.body.ingested).toBe(2);
    });

    it('returns 207 for a mixed batch', async () => {
      const batch = [validRecord, { garbage: true }];
      const res = await request(app).post('/api/v1/telemetry').send(batch);
      expect(res.status).toBe(207);
      expect(res.body.ingested).toBe(1);
      expect(res.body.failed).toBe(1);
    });

    it('returns 422 when all records in a batch are invalid', async () => {
      const res = await request(app).post('/api/v1/telemetry').send([{ a: 1 }, { b: 2 }]);
      expect(res.status).toBe(422);
    });
  });

  describe('response shape', () => {
    it('includes errors with index and reason on failure', async () => {
      const res = await request(app).post('/api/v1/telemetry').send([validRecord, { bad: true }]);
      const err = res.body.errors[0];
      expect(err.index).toBe(1);
      expect(typeof err.reason).toBe('string');
    });

    it('response record contains exactly the DTO fields — no internal fields leak', async () => {
      const res = await request(app).post('/api/v1/telemetry').send(validRecord);
      const record = res.body.records[0];
      expect(Object.keys(record).sort()).toEqual(
        ['droneId', 'eventType', 'id', 'receivedAt', 'statusCode', 'telemetryData', 'timestamp'].sort(),
      );
    });
  });
});
