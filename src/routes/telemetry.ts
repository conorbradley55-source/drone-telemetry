import { Router } from 'express';
import { TelemetryService } from '../services/telemetryService';
import { TelemetryController } from '../controllers/telemetryController';

export function createTelemetryRouter(service: TelemetryService): Router {
  const controller = new TelemetryController(service);
  const router = Router();
  router.post('/', controller.ingest);
  return router;
}
