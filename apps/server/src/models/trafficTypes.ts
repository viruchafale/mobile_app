import { CongestionCategory } from '../utils/geo';

export type DataSourceType =
  | 'observed_sensor'
  | 'historical_dataset'
  | 'synthetic_sample'
  | 'synthetic_simulation'
  | 'osm_derived_metadata';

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
  dataSource: DataSourceType;
  isSimulated: boolean;
  distanceKm?: number;
}

export interface IncidentRecord {
  id: string;
  category:
    | 'accident'
    | 'road_closure'
    | 'construction'
    | 'waterlogging'
    | 'vehicle_breakdown'
    | 'heavy_congestion'
    | 'other_obstruction';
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
  modelMetrics?: Record<string, unknown>;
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
