export type CongestionCategory = 'low' | 'moderate' | 'heavy' | 'severe';

export interface RoadSegmentTraffic {
  id: string;
  segmentCode: string;
  name: string;
  corridor: string;
  cityZone: string;
  roadType: string;
  lanes: number;
  speedLimitKmh: number;
  latitude: number;
  longitude: number;
  avgSpeedKmh: number;
  congestionScore: number;
  congestionCategory: CongestionCategory;
  observedAt: string;
  dataSource: string;
  isSimulated: boolean;
  distanceKm?: number;
}

export type IncidentCategory =
  | 'accident'
  | 'road_closure'
  | 'construction'
  | 'waterlogging'
  | 'vehicle_breakdown'
  | 'heavy_congestion'
  | 'other_obstruction';

export interface IncidentRecord {
  id: string;
  category: IncidentCategory;
  title: string;
  description: string;
  locationName: string;
  latitude: number;
  longitude: number;
  severity: 'low' | 'moderate' | 'high' | 'critical';
  status: 'active' | 'verified' | 'resolved';
  isSample: boolean;
  reportedAt: string;
  updatedAt: string;
}

export interface PredictionHorizon {
  horizon_minutes: number;
  target_time: string;
  predicted_congestion_score: number;
  predicted_speed_kmh: number;
  predicted_category: CongestionCategory;
  estimated_duration_min: number;
  expected_delay_min: number;
  confidence_score: number;
}

export interface InfluencingFactor {
  factor: string;
  detail: string;
  impact: 'low' | 'moderate' | 'high';
}

export interface TrafficPredictionRecord {
  id: string;
  originName: string;
  originLat: number;
  originLng: number;
  destinationName: string;
  destinationLat: number;
  destinationLng: number;
  departureTime: string;
  distanceKm: number;
  predictedSpeedKmh: number;
  predictedCongestionScore: number;
  predictedCategory: CongestionCategory;
  estimatedDurationMin: number;
  expectedDelayMin: number;
  confidenceScore: number;
  horizons: PredictionHorizon[];
  influencingFactors: InfluencingFactor[];
  explanation: string;
  modelName: string;
  modelVersion: string;
  trainingDataSource: string;
  isSimulated: boolean;
  predictionTimestamp: string;
  modelMetrics?: {
    congestion_score_regression?: { mae: number; rmse: number; r2: number };
    speed_regression?: { mae: number; rmse: number; r2: number };
    category_classification?: {
      accuracy: number;
      precision_weighted: number;
      recall_weighted: number;
      f1_weighted: number;
      f1_macro: number;
    };
  };
}

export interface RouteAlternative {
  routeId: string;
  label: string;
  summary: string;
  distanceKm: number;
  baseDurationMin: number;
  estimatedDurationMin: number;
  expectedDelayMin: number;
  predictedCongestionScore: number;
  predictedCategory: CongestionCategory;
  predictedSpeedKmh: number;
  confidenceScore: number;
  routingSource: 'osrm_openstreetmap' | 'demonstration_fallback';
  isDemonstrationRoute: boolean;
  isSimulatedTraffic: boolean;
  geometry: Array<{ latitude: number; longitude: number }>;
  tags: string[];
}

export interface AnalyticsOverviewResponse {
  overview: {
    totalSegments: number;
    totalObservations: number;
    simulatedObservations: number;
    observedSensorCount: number;
    activeIncidents: number;
    sampleIncidents: number;
    userIncidents: number;
    totalPredictionsLogged: number;
    averageNetworkCongestion: number;
    averageNetworkSpeedKmh: number;
  };
  incidentStats: Array<{ category: string; count: number }>;
  modelMetadata: {
    model_name: string;
    version: string;
    algorithm: string;
    training_data_source: string;
    is_synthetic_training: boolean;
    split_strategy: string;
    dataset_rows_total: number;
    evaluation_metrics: {
      congestion_score_regression: { mae: number; rmse: number; r2: number };
      speed_regression: { mae: number; rmse: number; r2: number };
      category_classification: {
        accuracy: number;
        precision_weighted: number;
        recall_weighted: number;
        f1_weighted: number;
        f1_macro: number;
      };
    };
    note?: string;
  } | null;
  dataProvenance: {
    hasRealSensorFeed: boolean;
    simulatedRecords: number;
    observedRecords: number;
    notice: string;
  };
}

export interface CongestionTrendsResponse {
  byHour: Array<{
    hour: number;
    avgCongestionScore: number;
    avgSpeedKmh: number;
    sampleCount: number;
  }>;
  byWeekday: Array<{
    dayOfWeek: number;
    dayName: string;
    avgCongestionScore: number;
    avgSpeedKmh: number;
    sampleCount: number;
  }>;
  isSimulated: boolean;
  label: string;
}

export interface HotspotItem {
  segmentId: string;
  segmentCode: string;
  name: string;
  corridor: string;
  cityZone: string;
  latitude: number;
  longitude: number;
  avgCongestionScore: number;
  peakCongestionScore: number;
  avgSpeedKmh: number;
  isSimulated: boolean;
}

export interface HealthResponse {
  ok: boolean;
  service: string;
  timestamp: string;
  database: { ok: boolean; mode: string; details: string };
  mlModel: {
    name: string;
    version: string;
    isSyntheticTraining: boolean;
  } | null;
}
