import { NextFunction, Request, Response } from 'express';
import { TelemetryService } from '../services/telemetryService';
import { TelemetryInputDTO } from '../dto/telemetry.dto';
import { toIngestionResponseDTO } from '../mappers/telemetry.mapper';
import { logger } from '../lib/logger';

export class TelemetryController {
  constructor(private readonly service: TelemetryService) {}

  ingest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body: TelemetryInputDTO = req.body;

      if (body === undefined || body === null || (typeof body === 'object' && !Array.isArray(body) && Object.keys(body as object).length === 0)) {
        res.status(400).json({ error: 'Request body is required' });
        return;
      }

      const isBatch = Array.isArray(body);
      logger.info('Telemetry ingestion request received', {
        isBatch,
        count: isBatch ? (body as unknown[]).length : 1,
      });

      const result = await this.service.ingest(body);
      const response = toIngestionResponseDTO(result);

      // 201: all records ingested, 207: partial success, 422: all records rejected
      const status = result.ingested === 0 ? 422 : result.failed > 0 ? 207 : 201;
      res.status(status).json(response);
    } catch (err) {
      next(err);
    }
  };
}
