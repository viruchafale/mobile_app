import {
  IncidentRecord,
  RoadSegmentTraffic,
  TrafficPredictionRecord,
} from '../models/trafficTypes';

export interface TrafficObservationRow {
  segmentCode: string;
  locationName: string;
  latitude: number;
  longitude: number;
  observedAt: string;
  avgSpeedKmh: number;
  congestionScore: number;
  congestionCategory: 'low' | 'moderate' | 'heavy' | 'severe';
  dataSource: 'observed_sensor' | 'historical_dataset' | 'synthetic_sample';
  isSimulated: boolean;
}

export interface AnalyticsOverviewData {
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
}

export interface HourlyCongestionPoint {
  hour: number;
  avgCongestionScore: number;
  avgSpeedKmh: number;
  sampleCount: number;
}

export interface WeekdayCongestionPoint {
  dayOfWeek: number;
  dayName: string;
  avgCongestionScore: number;
  avgSpeedKmh: number;
  sampleCount: number;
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

export interface IncidentCategoryStat {
  category: string;
  count: number;
}

export interface DatabaseAdapter {
  readonly mode: 'postgres_postgis' | 'sqlite_local_fallback';
  init(): Promise<void>;
  healthCheck(): Promise<{ ok: boolean; mode: string; details: string }>;
  close(): Promise<void>;

  // Traffic
  listTraffic(filters: {
    q?: string;
    category?: string;
    hour?: number;
  }): Promise<RoadSegmentTraffic[]>;
  getTrafficById(id: string): Promise<RoadSegmentTraffic | null>;
  findNearbyTraffic(
    lat: number,
    lng: number,
    radiusKm: number
  ): Promise<RoadSegmentTraffic[]>;

  // Predictions
  savePrediction(
    record: Omit<TrafficPredictionRecord, 'id'> & { id?: string }
  ): Promise<TrafficPredictionRecord>;
  getPredictionById(id: string): Promise<TrafficPredictionRecord | null>;
  registerModelMetadata(metadata: Record<string, unknown>): Promise<void>;

  // Incidents
  listIncidents(filters: {
    category?: string;
    status?: string;
  }): Promise<IncidentRecord[]>;
  getIncidentById(id: string): Promise<IncidentRecord | null>;
  createIncident(input: {
    category: IncidentRecord['category'];
    title: string;
    description: string;
    locationName: string;
    latitude: number;
    longitude: number;
    severity: IncidentRecord['severity'];
  }): Promise<IncidentRecord>;

  // Analytics
  getAnalyticsOverview(): Promise<AnalyticsOverviewData>;
  getHourlyAndWeekdayCongestion(): Promise<{
    byHour: HourlyCongestionPoint[];
    byWeekday: WeekdayCongestionPoint[];
  }>;
  getHotspots(limit?: number): Promise<HotspotItem[]>;
  getIncidentStats(): Promise<IncidentCategoryStat[]>;
}
