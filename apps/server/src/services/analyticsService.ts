import { getDb } from '../db';
import { predictionService } from './predictionService';

export class AnalyticsService {
  async getOverview() {
    const [overview, incidentStats] = await Promise.all([
      getDb().getAnalyticsOverview(),
      getDb().getIncidentStats(),
    ]);
    const modelMeta = predictionService.getModelMetadata();

    return {
      overview,
      incidentStats,
      modelMetadata: modelMeta,
      dataProvenance: {
        hasRealSensorFeed: overview.observedSensorCount > 0,
        simulatedRecords: overview.simulatedObservations,
        observedRecords: overview.observedSensorCount,
        notice:
          overview.observedSensorCount === 0
            ? 'Current traffic metrics are derived from historical/synthetic baseline records and community incident reports.'
            : 'Includes real observed sensor records alongside historical/synthetic baselines.',
      },
    };
  }

  async getCongestionTrends() {
    const trends = await getDb().getHourlyAndWeekdayCongestion();
    return {
      ...trends,
      isSimulated: true,
      label: 'Historical / Synthetic Baseline Trends (Delhi NCR)',
    };
  }

  async getHotspots(limit = 8) {
    const hotspots = await getDb().getHotspots(limit);
    return {
      hotspots,
      count: hotspots.length,
      isSimulated: hotspots.some((h) => h.isSimulated),
    };
  }
}

export const analyticsService = new AnalyticsService();
