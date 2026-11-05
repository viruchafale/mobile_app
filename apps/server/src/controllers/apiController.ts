import { NextFunction, Request, Response } from 'express';
import { getDb } from '../db';
import { predictionService } from '../services/predictionService';
import {
  nearbyTrafficQuerySchema,
  trafficQuerySchema,
  createPredictionSchema,
  compareRoutesSchema,
  createIncidentSchema,
  incidentQuerySchema,
} from '../validators/schemas';
import { trafficService } from '../services/trafficService';
import { routeService } from '../services/routeService';
import { incidentService } from '../services/incidentService';
import { analyticsService } from '../services/analyticsService';

export async function getHealth(_req: Request, res: Response, next: NextFunction) {
  try {
    const dbHealth = await getDb().healthCheck();
    const modelMeta = predictionService.getModelMetadata();
    res.json({
      ok: true,
      service: 'gridlock-api',
      timestamp: new Date().toISOString(),
      database: dbHealth,
      mlModel: modelMeta
        ? {
            name: modelMeta.model_name,
            version: modelMeta.version,
            isSyntheticTraining: modelMeta.is_synthetic_training,
          }
        : null,
    });
  } catch (err) {
    next(err);
  }
}

export async function listTraffic(req: Request, res: Response, next: NextFunction) {
  try {
    const query = trafficQuerySchema.parse(req.query);
    const data = await trafficService.listTraffic(query);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getNearbyTraffic(req: Request, res: Response, next: NextFunction) {
  try {
    const query = nearbyTrafficQuerySchema.parse(req.query);
    const data = await trafficService.findNearby(query.lat, query.lng, query.radiusKm);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getTrafficById(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await trafficService.getTrafficById(String(req.params.id));
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function createPrediction(req: Request, res: Response, next: NextFunction) {
  try {
    const payload = createPredictionSchema.parse(req.body);
    const data = await predictionService.createPrediction(payload);
    res.status(201).json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getPredictionById(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await predictionService.getPredictionById(String(req.params.id));
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function compareRoutes(req: Request, res: Response, next: NextFunction) {
  try {
    const payload = compareRoutesSchema.parse(req.body);
    const data = await routeService.compareRoutes(payload);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function listIncidents(req: Request, res: Response, next: NextFunction) {
  try {
    const query = incidentQuerySchema.parse(req.query);
    const data = await incidentService.listIncidents(query);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function createIncident(req: Request, res: Response, next: NextFunction) {
  try {
    const payload = createIncidentSchema.parse(req.body);
    const data = await incidentService.createIncident(payload);
    res.status(201).json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getIncidentById(req: Request, res: Response, next: NextFunction) {
  try {
    const data = await incidentService.getIncidentById(String(req.params.id));
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getAnalyticsOverview(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await analyticsService.getOverview();
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getAnalyticsCongestion(_req: Request, res: Response, next: NextFunction) {
  try {
    const data = await analyticsService.getCongestionTrends();
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}

export async function getAnalyticsHotspots(req: Request, res: Response, next: NextFunction) {
  try {
    const limit = Math.min(20, Math.max(1, Number(req.query.limit || 8)));
    const data = await analyticsService.getHotspots(limit);
    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
}
