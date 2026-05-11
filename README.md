# Drone Telemetry Pipeline

Ingests, validates, and persists telemetry records from a fleet of autonomous delivery drones. Invalid records in a batch are rejected with field-level errors without blocking the valid ones.

---

## Solution Design

Two ingestion paths, one processing pipeline:

```
POST /api/v1/telemetry  (JSON body)          data/inbox/  (JSON or CSV files)
        │                                            │
        ▼                                            ▼
TelemetryController                         FileWatcher (chokidar)
        │                                            │
        └──────────────────┬─────────────────────────┘
                           ▼
                  TelemetryService       ← validates each record, collects errors
                           │
              ┌────────────┴────────────┐
              ▼                         ▼
     TelemetryRepository          errors[]
     .saveMany()  ──▶  PostgreSQL  returned / logged
```

Files that produce at least one stored record move to `data/processed/`. Files that fail entirely — parse errors, all records invalid, empty — move to `data/failed/`.

### Partial batch semantics

A bad record does not poison the whole payload:

| Outcome | HTTP status |
|---|---|
| All records valid | `201 Created` |
| Some valid, some rejected | `207 Multi-Status` |
| All records rejected | `422 Unprocessable Entity` |
| Empty body | `400 Bad Request` |

---

## Key Choices

**TypeScript + Express.** Express keeps the footprint small — this is a single-purpose ingest service, not a full application. TypeScript makes the data contracts (schemas, interfaces, DTOs) compiler-enforced rather than convention-based.

**Zod for validation.** One schema definition produces both the runtime validator and the TypeScript type — they can't drift apart. `safeParse` is used instead of `parse` so the whole batch is evaluated before returning; errors are collected per-record, not thrown on the first failure.

**Composition root.** `src/index.ts` is the only place that calls `new`. The repository, service, HTTP app, and file watcher are all wired here and nowhere else. Dependencies flow downward from one visible point, which also means tests can build their own graphs without touching any shared state.

**DTO + mapper layer.** `TelemetryInputDTO` (unvalidated input), `TelemetryRecord` (validated domain model), and `TelemetryResponseDTO` (API contract) are three separate types. The mapper in `src/mappers/` lists every response field explicitly — a new internal field on the domain model won't appear in responses unless it's deliberately added there.

**Interface Segregation on the repository.** `TelemetryWriteRepository` exposes only `saveMany`. `TelemetryReadRepository` exposes `findById` and `findByDroneId`. The ingestion service depends on the write interface only; the read interface is there for when query endpoints get added. Both concrete implementations satisfy both.

**PostgreSQL + JSONB.** `telemetry_data` varies by event type — a `TAKEOFF` carries location and speed, an `ALERT` might only have battery. JSONB stores this without a nullable column per field while still being indexable. Batch inserts run in a single `BEGIN / COMMIT` transaction; a mid-batch failure rolls everything back.

**Schema:**

```sql
CREATE TABLE telemetry_records (
  id             UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  drone_id       VARCHAR(64) NOT NULL,
  timestamp      TIMESTAMPTZ NOT NULL,
  event_type     VARCHAR(20) NOT NULL,
  status_code    INTEGER     NOT NULL,
  telemetry_data JSONB       NOT NULL,
  received_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

Indexes on `drone_id`, `timestamp`, and `event_type` cover the three most likely query patterns without over-indexing.

**Docker Compose.** Two services: `postgres:16-alpine` with a `pg_isready` health check, and the app built from a multi-stage Dockerfile (compile in `builder`, copy only `dist/` and prod deps into `production`, run as non-root `node` user). The app waits for Postgres to be healthy before starting, then runs idempotent migrations on startup.

**Structured logging.** Every log line is a JSON object. Suppressed in the test environment. In production these forward directly to any aggregation system without parsing.

---

## Running Locally

**Prerequisites:** Node.js 20+, npm. Docker Desktop only needed for Option B.

```bash
npm install
```

### Option A — In-memory (no database)

```bash
# Terminal 1
npm run dev

# Terminal 2 — POST via HTTP
npm run ingest:sample

# Terminal 2 — OR drop files into data/inbox/
npm run watcher:demo
```

### Option B — Full stack with Postgres

```bash
docker compose up --build
```

Once the app logs `Drone telemetry API started`, run `npm run ingest:sample` from a second terminal.

```bash
docker compose down      # keeps the volume
docker compose down -v   # also removes the volume
```

### Configuration

Before running either option, copy the example env file and fill in your credentials:

```bash
cp .env.example .env
```

| Variable | Description |
|---|---|
| `PORT` | HTTP port (default `3000`) |
| `NODE_ENV` | Environment |
| `POSTGRES_USER` | Postgres username (used by both the container and the connection URL) |
| `POSTGRES_PASSWORD` | Postgres password. If it contains `/` or `:`, percent-encode them in `DATABASE_URL` (`/` → `%2F`, `:` → `%3A`) |
| `DATABASE_URL` | Full Postgres connection URL. Omit to use the in-memory store instead. |

`docker-compose.yml` reads these variables directly — no credentials are hardcoded in the file.

### API

**POST** `/api/v1/telemetry` — single record or array.

```jsonc
{
  "droneId": "DRONE-001",
  "timestamp": "2024-06-01T08:00:00.000Z",
  "eventType": "STATUS", // TAKEOFF | LANDING | HOVER | WAYPOINT | ALERT | STATUS
  "statusCode": 0,
  "telemetryData": {
    "battery": 85,          // 0–100 %
    "location": { "lat": 53.35, "lon": -6.26, "altitude": 80 },
    "speed": 12.4,          // m/s, ≥ 0
    "heading": 92,          // 0–360 °
    "signalStrength": -65   // dBm, ≤ 0
  }
}
```

## Tests

```bash
npm test                 # all tests
npm run test:coverage    # with coverage report
```

41 tests, all in-process, no external dependencies.

| Suite | What it covers |
|---|---|
| `telemetry.service.test.ts` | Service in isolation — every validation rule, batch cases |
| `telemetry.mapper.test.ts` | DTO field-set assertion — proves no internal fields leak |
| `telemetry.routes.test.ts` | Full HTTP contract — status codes, response shape end-to-end |
| `fileWatcher.test.ts` | Parse logic and file routing against real temp directories |
| `app.test.ts` | Health check, 404 handler, malformed JSON body |

---

## Assumptions

- `timestamp` is drone-reported; `received_at` is server-assigned. The gap between them surfaces clock drift and delayed delivery.
- The schema is built for future queryability — indexes on `drone_id`, `timestamp`, and `event_type` cover the obvious access patterns. No query endpoints are exposed yet.
- `statusCode` is firmware-defined.
- Drones don't POST directly. An upstream gateway or broker is assumed to forward records here, keeping the transport protocol separate from the ingest logic.
- No authentication is implemented. In production this sits behind an API gateway with token auth.

