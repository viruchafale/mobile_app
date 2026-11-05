import { Router } from 'express';
import {
  compareRoutes,
  createIncident,
  createPrediction,
  getAnalyticsCongestion,
  getAnalyticsHotspots,
  getAnalyticsOverview,
  getHealth,
  getIncidentById,
  getNearbyTraffic,
  getPredictionById,
  getTrafficById,
  listIncidents,
  listTraffic,
} from '../controllers/apiController';

export const apiRouter = Router();

// Health
apiRouter.get('/health', getHealth);

// Traffic
apiRouter.get('/traffic/nearby', getNearbyTraffic);
apiRouter.get('/traffic', listTraffic);
apiRouter.get('/traffic/:id', getTrafficById);

// Predictions
apiRouter.post('/predictions', createPrediction);
apiRouter.get('/predictions/:id', getPredictionById);

// Routes
apiRouter.post('/routes/compare', compareRoutes);

// Incidents
apiRouter.get('/incidents', listIncidents);
apiRouter.post('/incidents', createIncident);
apiRouter.get('/incidents/:id', getIncidentById);

// Analytics
apiRouter.get('/analytics/overview', getAnalyticsOverview);
apiRouter.get('/analytics/congestion', getAnalyticsCongestion);
apiRouter.get('/analytics/hotspots', getAnalyticsHotspots);
