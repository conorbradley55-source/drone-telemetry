-- Reference schema. The application runs these migrations automatically on startup
-- via src/db/client.ts:runMigrations(). This file is kept for documentation.

CREATE TABLE IF NOT EXISTS telemetry_records (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  drone_id       VARCHAR(64) NOT NULL,
  timestamp      TIMESTAMPTZ NOT NULL,
  event_type     VARCHAR(20) NOT NULL,
  status_code    INTEGER     NOT NULL,
  telemetry_data JSONB       NOT NULL,
  received_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Query patterns we want fast:
--   WHERE drone_id = $1                    → all events for a drone
--   WHERE timestamp BETWEEN $1 AND $2      → events in a time window
--   WHERE event_type = 'ALERT'             → all alerts
CREATE INDEX IF NOT EXISTS idx_tel_drone_id   ON telemetry_records(drone_id);
CREATE INDEX IF NOT EXISTS idx_tel_timestamp  ON telemetry_records(timestamp);
CREATE INDEX IF NOT EXISTS idx_tel_event_type ON telemetry_records(event_type);
