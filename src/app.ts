import express, { Application, NextFunction, Request, Response } from 'express';
import { TelemetryService } from './services/telemetryService';
import { createTelemetryRouter } from './routes/telemetry';
import { errorHandler } from './middleware/errorHandler';

export function createApp(service: TelemetryService): Application {
  const app = express();

  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.use('/api/v1/telemetry', createTelemetryRouter(service));

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: 'Not found' });
  });

  // Express sets err.status = 400 on JSON parse failures — return 400, not 500.
  app.use((err: Error & { status?: number }, _req: Request, res: Response, next: NextFunction) => {
    if (err.status === 400 && err.message.includes('JSON')) {
      res.status(400).json({ error: 'Invalid JSON in request body' });
      return;
    }
    next(err);
  });

  app.use(errorHandler);

  return app;
}
