import request from 'supertest';
import { createApp } from '../src/app';
import { TelemetryService } from '../src/services/telemetryService';
import { InMemoryTelemetryRepository } from '../src/repositories/telemetryRepository';

const app = createApp(new TelemetryService(new InMemoryTelemetryRepository()));

describe('GET /health', () => {
  it('returns 200 with status ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.timestamp).toBeDefined();
  });
});

describe('unknown routes', () => {
  it('returns 404 JSON for an unknown path', async () => {
    const res = await request(app).get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.error).toBe('Not found');
  });
});

describe('malformed JSON body', () => {
  it('returns 400 for invalid JSON', async () => {
    const res = await request(app)
      .post('/api/v1/telemetry')
      .set('Content-Type', 'application/json')
      .send('{invalid json}');
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/JSON/i);
  });
});
