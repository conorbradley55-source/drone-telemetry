import { z } from 'zod';

export const EventTypeSchema = z.enum([
  'TAKEOFF',
  'LANDING',
  'HOVER',
  'WAYPOINT',
  'ALERT',
  'STATUS',
]);

export const TelemetryDataSchema = z
  .object({
    battery: z.number().min(0).max(100).optional(),
    location: z
      .object({
        lat: z.number().min(-90).max(90),
        lon: z.number().min(-180).max(180),
        altitude: z.number(),
      })
      .optional(),
    speed: z.number().min(0).optional(),
    heading: z.number().min(0).max(360).optional(),
    signalStrength: z.number().max(0).optional(),
  })
  .refine((d) => Object.keys(d).length > 0, {
    message: 'telemetryData must contain at least one field',
  });

export const TelemetryRecordSchema = z.object({
  droneId: z.string().min(1).max(64),
  timestamp: z.string().datetime({ message: 'timestamp must be an ISO 8601 datetime' }),
  eventType: EventTypeSchema,
  statusCode: z.number().int().min(0),
  telemetryData: TelemetryDataSchema,
});

export type EventType = z.infer<typeof EventTypeSchema>;
export type TelemetryData = z.infer<typeof TelemetryDataSchema>;
export type TelemetryRecord = z.infer<typeof TelemetryRecordSchema>;

export interface StoredTelemetryRecord extends TelemetryRecord {
  id: string;
  receivedAt: string;
}

export interface IngestionResult {
  ingested: number;
  failed: number;
  errors: Array<{ index: number; droneId?: string; reason: string }>;
  records: StoredTelemetryRecord[];
}
