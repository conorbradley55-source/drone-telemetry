import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { parseJsonContent, parseCsvContent, processInboxFile } from '../src/watcher/fileWatcher';
import { TelemetryService } from '../src/services/telemetryService';
import { InMemoryTelemetryRepository } from '../src/repositories/telemetryRepository';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeService(): TelemetryService {
  return new TelemetryService(new InMemoryTelemetryRepository());
}

async function makeTempDirs(): Promise<{ inbox: string; processed: string; failed: string }> {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), 'watcher-test-'));
  const inbox = path.join(base, 'inbox');
  const processed = path.join(base, 'processed');
  const failed = path.join(base, 'failed');
  await Promise.all([fs.mkdir(inbox), fs.mkdir(processed), fs.mkdir(failed)]);
  return { inbox, processed, failed };
}

const VALID_RECORD = {
  droneId: 'DRONE-001',
  timestamp: '2024-06-01T08:00:00.000Z',
  eventType: 'STATUS',
  statusCode: 0,
  telemetryData: { battery: 85 },
};

const INVALID_RECORD = {
  droneId: 'DRONE-BAD',
  timestamp: 'not-a-date',
  eventType: 'STATUS',
  statusCode: 0,
  telemetryData: { battery: 85 },
};

// ---------------------------------------------------------------------------
// parseJsonContent
// ---------------------------------------------------------------------------

describe('parseJsonContent', () => {
  it('wraps a single object in an array', () => {
    const result = parseJsonContent(JSON.stringify(VALID_RECORD));
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ droneId: 'DRONE-001' });
  });

  it('returns an array as-is', () => {
    const result = parseJsonContent(JSON.stringify([VALID_RECORD, VALID_RECORD]));
    expect(result).toHaveLength(2);
  });

  it('throws on invalid JSON', () => {
    expect(() => parseJsonContent('{bad json')).toThrow();
  });
});

// ---------------------------------------------------------------------------
// parseCsvContent
// ---------------------------------------------------------------------------

describe('parseCsvContent', () => {
  it('parses a row with all telemetry fields', () => {
    const csv = [
      'droneId,timestamp,eventType,statusCode,battery,lat,lon,altitude,speed,heading,signalStrength',
      'DRONE-001,2024-06-01T08:00:00.000Z,STATUS,0,85,53.35,-6.26,80,12.4,92,-65',
    ].join('\n');

    const [record] = parseCsvContent(csv) as Record<string, unknown>[];
    expect(record.droneId).toBe('DRONE-001');
    expect(record.statusCode).toBe(0);
    const td = record.telemetryData as Record<string, unknown>;
    expect(td.battery).toBe(85);
    expect((td.location as Record<string, unknown>).lat).toBe(53.35);
    expect(td.signalStrength).toBe(-65);
  });

  it('assembles telemetryData from partial columns', () => {
    const csv = [
      'droneId,timestamp,eventType,statusCode,battery,lat,lon,altitude,speed,heading,signalStrength',
      'DRONE-003,2024-06-01T08:02:00.000Z,ALERT,2,12,,,,,,  -88',
    ].join('\n');

    const [record] = parseCsvContent(csv) as Record<string, unknown>[];
    const td = record.telemetryData as Record<string, unknown>;
    expect(td.battery).toBe(12);
    expect(td.location).toBeUndefined();
    expect(td.signalStrength).toBe(-88);
  });

  it('returns empty array when only a header row is present', () => {
    const csv =
      'droneId,timestamp,eventType,statusCode,battery,lat,lon,altitude,speed,heading,signalStrength';
    expect(parseCsvContent(csv)).toHaveLength(0);
  });

  it('returns empty array for blank content', () => {
    expect(parseCsvContent('  \n  ')).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// processInboxFile
// ---------------------------------------------------------------------------

describe('processInboxFile', () => {
  it('moves a valid JSON file to processed/ and persists records', async () => {
    const { inbox, processed, failed } = await makeTempDirs();
    const service = makeService();

    const filePath = path.join(inbox, 'batch.json');
    await fs.writeFile(filePath, JSON.stringify([VALID_RECORD]));

    await processInboxFile(filePath, service, processed, failed);

    const processedFiles = await fs.readdir(processed);
    expect(processedFiles).toContain('batch.json');

    const inboxFiles = await fs.readdir(inbox);
    expect(inboxFiles).not.toContain('batch.json');
  });

  it('moves an all-invalid JSON file to failed/', async () => {
    const { inbox, processed, failed } = await makeTempDirs();
    const service = makeService();

    const filePath = path.join(inbox, 'bad.json');
    await fs.writeFile(filePath, JSON.stringify([INVALID_RECORD]));

    await processInboxFile(filePath, service, processed, failed);

    const failedFiles = await fs.readdir(failed);
    expect(failedFiles).toContain('bad.json');

    const processedFiles = await fs.readdir(processed);
    expect(processedFiles).not.toContain('bad.json');
  });

  it('moves a valid CSV file to processed/', async () => {
    const { inbox, processed, failed } = await makeTempDirs();
    const service = makeService();

    const csv = [
      'droneId,timestamp,eventType,statusCode,battery,lat,lon,altitude,speed,heading,signalStrength',
      'DRONE-001,2024-06-01T08:00:00.000Z,STATUS,0,85,53.35,-6.26,80,12.4,92,-65',
    ].join('\n');

    const filePath = path.join(inbox, 'data.csv');
    await fs.writeFile(filePath, csv);

    await processInboxFile(filePath, service, processed, failed);

    const processedFiles = await fs.readdir(processed);
    expect(processedFiles).toContain('data.csv');
  });

  it('moves a file with malformed JSON to failed/', async () => {
    const { inbox, processed, failed } = await makeTempDirs();
    const service = makeService();

    const filePath = path.join(inbox, 'corrupt.json');
    await fs.writeFile(filePath, '{invalid json]');

    await processInboxFile(filePath, service, processed, failed);

    const failedFiles = await fs.readdir(failed);
    expect(failedFiles).toContain('corrupt.json');
  });

  it('moves an empty-records file to failed/', async () => {
    const { inbox, processed, failed } = await makeTempDirs();
    const service = makeService();

    const filePath = path.join(inbox, 'empty.csv');
    await fs.writeFile(filePath, 'droneId,timestamp,eventType,statusCode');

    await processInboxFile(filePath, service, processed, failed);

    const failedFiles = await fs.readdir(failed);
    expect(failedFiles).toContain('empty.csv');
  });

  it('partial batch: moves to processed/ when at least one record is valid', async () => {
    const { inbox, processed, failed } = await makeTempDirs();
    const service = makeService();

    const filePath = path.join(inbox, 'mixed.json');
    await fs.writeFile(filePath, JSON.stringify([VALID_RECORD, INVALID_RECORD]));

    await processInboxFile(filePath, service, processed, failed);

    const processedFiles = await fs.readdir(processed);
    expect(processedFiles).toContain('mixed.json');
  });
});
