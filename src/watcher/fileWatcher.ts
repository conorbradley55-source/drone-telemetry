import chokidar, { FSWatcher } from 'chokidar';
import fs from 'fs/promises';
import path from 'path';
import { TelemetryService } from '../services/telemetryService';
import { logger } from '../lib/logger';

// ---------------------------------------------------------------------------
// Parsers
// ---------------------------------------------------------------------------

export function parseJsonContent(content: string): unknown[] {
  const parsed: unknown = JSON.parse(content);
  return Array.isArray(parsed) ? parsed : [parsed];
}

/**
 * Parses a flat CSV into telemetry records.
 * Expected header (all telemetryData columns optional):
 *   droneId,timestamp,eventType,statusCode,battery,lat,lon,altitude,speed,heading,signalStrength
 */
export function parseCsvContent(content: string): unknown[] {
  const lines = content
    .trim()
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) return [];

  const headers = lines[0].split(',').map((h) => h.trim());

  return lines.slice(1).map((line) => {
    const values = line.split(',').map((v) => v.trim());
    const raw: Record<string, string> = {};
    headers.forEach((h, i) => {
      raw[h] = values[i] ?? '';
    });

    const record: Record<string, unknown> = {
      droneId: raw.droneId,
      timestamp: raw.timestamp,
      eventType: raw.eventType,
      statusCode: raw.statusCode !== '' ? Number(raw.statusCode) : undefined,
    };

    const telemetryData: Record<string, unknown> = {};

    const simpleFields = ['battery', 'speed', 'heading', 'signalStrength'] as const;
    for (const field of simpleFields) {
      if (raw[field] !== '' && raw[field] !== undefined) {
        telemetryData[field] = Number(raw[field]);
      }
    }

    const hasLocation = ['lat', 'lon', 'altitude'].some(
      (k) => raw[k] !== '' && raw[k] !== undefined,
    );
    if (hasLocation) {
      telemetryData.location = {
        lat: raw.lat !== '' ? Number(raw.lat) : undefined,
        lon: raw.lon !== '' ? Number(raw.lon) : undefined,
        altitude: raw.altitude !== '' ? Number(raw.altitude) : undefined,
      };
    }

    if (Object.keys(telemetryData).length > 0) {
      record.telemetryData = telemetryData;
    }

    return record;
  });
}

export async function parseFile(filePath: string): Promise<unknown[]> {
  const ext = path.extname(filePath).toLowerCase();
  const content = await fs.readFile(filePath, 'utf-8');

  if (ext === '.json') return parseJsonContent(content);
  if (ext === '.csv') return parseCsvContent(content);

  throw new Error(`Unsupported file type: ${ext}`);
}

// ---------------------------------------------------------------------------
// Core processing — separated from chokidar so it can be unit-tested directly
// ---------------------------------------------------------------------------

export async function processInboxFile(
  filePath: string,
  service: TelemetryService,
  processedDir: string,
  failedDir: string,
): Promise<void> {
  const filename = path.basename(filePath);

  let records: unknown[];
  try {
    records = await parseFile(filePath);
  } catch (err) {
    logger.error('File watcher: parse error', {
      file: filename,
      error: err instanceof Error ? err.message : String(err),
    });
    await moveFile(filePath, failedDir);
    return;
  }

  if (records.length === 0) {
    logger.warn('File watcher: file contains no records', { file: filename });
    await moveFile(filePath, failedDir);
    return;
  }

  const result = await service.ingest(records);
  const destination = result.ingested > 0 ? processedDir : failedDir;

  logger.info('File watcher: processed file', {
    file: filename,
    ingested: result.ingested,
    failed: result.failed,
    destination: result.ingested > 0 ? 'processed' : 'failed',
  });

  await moveFile(filePath, destination);
}

async function moveFile(src: string, destDir: string): Promise<void> {
  await fs.mkdir(destDir, { recursive: true });
  const dest = path.join(destDir, path.basename(src));
  await fs.rename(src, dest);
}

// ---------------------------------------------------------------------------
// Chokidar watcher
// ---------------------------------------------------------------------------

export function startFileWatcher(service: TelemetryService, inboxDir: string): FSWatcher {
  const baseDir = path.dirname(inboxDir);
  const processedDir = path.join(baseDir, 'processed');
  const failedDir = path.join(baseDir, 'failed');

  // usePolling is required when running inside Docker on Windows/Mac — native filesystem
  // events do not propagate through volume mounts on those platforms.
  const usePolling = process.env.CHOKIDAR_USEPOLLING === 'true' || process.env.NODE_ENV === 'production';

  const watcher = chokidar.watch(inboxDir, {
    persistent: true,
    ignoreInitial: false,
    // Wait for the file write to finish before triggering — prevents reading partial files.
    awaitWriteFinish: { stabilityThreshold: 500, pollInterval: 100 },
    ignored: /(^|[/\\])\../,
    usePolling,
    interval: 1000,
  });

  watcher.on('add', (filePath: string) => {
    const ext = path.extname(filePath).toLowerCase();
    if (ext !== '.json' && ext !== '.csv') return;

    logger.info('File watcher: detected new file', { file: path.basename(filePath) });
    processInboxFile(filePath, service, processedDir, failedDir).catch((err: unknown) => {
      logger.error('File watcher: unexpected error', {
        file: path.basename(filePath),
        error: err instanceof Error ? err.message : String(err),
      });
    });
  });

  logger.info('File watcher started', { directory: inboxDir });
  return watcher;
}
