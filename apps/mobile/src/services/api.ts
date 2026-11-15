import AsyncStorage from '@react-native-async-storage/async-storage';
import axios from 'axios';
import { getDefaultApiBaseUrl, loadSavedApiBaseUrl, saveApiBaseUrl } from '../constants/config';
import {
  AnalyticsOverviewResponse,
  CongestionTrendsResponse,
  HealthResponse,
  HotspotItem,
  IncidentCategory,
  IncidentRecord,
  RoadSegmentTraffic,
  RouteAlternative,
  TrafficPredictionRecord,
} from '../types';

const PREDICTION_HISTORY_KEY = '@gridlock/prediction_history';

class GridlockApiClient {
  private client: ReturnType<typeof axios.create>;
  private baseUrl: string;

  constructor() {
    this.baseUrl = getDefaultApiBaseUrl();
    this.client = axios.create({
      baseURL: `${this.baseUrl}/api`,
      timeout: 12000,
    });
  }

  async init(): Promise<string> {
    const saved = await loadSavedApiBaseUrl();
    this.setBaseUrlInMemory(saved);
    return saved;
  }

  getBaseUrl(): string {
    return this.baseUrl;
  }

  setBaseUrlInMemory(url: string): void {
    this.baseUrl = url.trim().replace(/\/+$/, '');
    this.client.defaults.baseURL = `${this.baseUrl}/api`;
  }

  async updateBaseUrl(url: string): Promise<string> {
    const saved = await saveApiBaseUrl(url);
    this.setBaseUrlInMemory(saved);
    return saved;
  }

  async getHealth(): Promise<HealthResponse> {
    const res = await this.client.get<HealthResponse>('/health');
    return res.data;
  }

  async getTraffic(params?: {
    q?: string;
    category?: string;
    hour?: number;
  }): Promise<{
    items: RoadSegmentTraffic[];
    meta: { count: number; isSimulated: boolean; dataSource: string; notice: string };
  }> {
    const res = await this.client.get('/traffic', { params });
    return res.data.data;
  }

  async getNearbyTraffic(lat: number, lng: number, radiusKm = 12): Promise<{
    items: RoadSegmentTraffic[];
    meta: { count: number; radiusKm: number; isSimulated: boolean };
  }> {
    const res = await this.client.get('/traffic/nearby', {
      params: { lat, lng, radiusKm },
    });
    return res.data.data;
  }

  async createPrediction(payload: {
    originName: string;
    originLat: number;
    originLng: number;
    destinationName: string;
    destinationLat: number;
    destinationLng: number;
    departureTime: string;
    weatherSeverity?: number;
    hasIncident?: boolean;
  }): Promise<TrafficPredictionRecord> {
    const res = await this.client.post('/predictions', payload);
    const pred = res.data.data as TrafficPredictionRecord;
    await this.savePredictionLocally(pred);
    return pred;
  }

  async compareRoutes(payload: {
    originName: string;
    originLat: number;
    originLng: number;
    destinationName: string;
    destinationLat: number;
    destinationLng: number;
    departureTime?: string;
    preference: 'fastest' | 'lowest_congestion' | 'shortest';
  }): Promise<{
    routes: RouteAlternative[];
    routingSource: 'osrm_openstreetmap' | 'demonstration_fallback';
    isDemonstrationRoute: boolean;
    attribution: string;
    departureTime: string;
  }> {
    const res = await this.client.post('/routes/compare', payload);
    return res.data.data;
  }

  async listIncidents(params?: {
    category?: string;
    status?: string;
  }): Promise<{
    items: IncidentRecord[];
    meta: { count: number; sampleCount: number; communityCount: number };
  }> {
    const res = await this.client.get('/incidents', { params });
    return res.data.data;
  }

  async createIncident(payload: {
    category: IncidentCategory;
    title: string;
    description: string;
    locationName: string;
    latitude: number;
    longitude: number;
    severity: 'low' | 'moderate' | 'high' | 'critical';
  }): Promise<IncidentRecord> {
    const res = await this.client.post('/incidents', payload);
    return res.data.data;
  }

  async getAnalyticsOverview(): Promise<AnalyticsOverviewResponse> {
    const res = await this.client.get('/analytics/overview');
    return res.data.data;
  }

  async getAnalyticsCongestion(): Promise<CongestionTrendsResponse> {
    const res = await this.client.get('/analytics/congestion');
    return res.data.data;
  }

  async getAnalyticsHotspots(limit = 8): Promise<{
    hotspots: HotspotItem[];
    count: number;
    isSimulated: boolean;
  }> {
    const res = await this.client.get('/analytics/hotspots', { params: { limit } });
    return res.data.data;
  }

  async savePredictionLocally(prediction: TrafficPredictionRecord): Promise<void> {
    try {
      const raw = await AsyncStorage.getItem(PREDICTION_HISTORY_KEY);
      const list: TrafficPredictionRecord[] = raw ? JSON.parse(raw) : [];
      const updated = [prediction, ...list.filter((p) => p.id !== prediction.id)].slice(0, 12);
      await AsyncStorage.setItem(PREDICTION_HISTORY_KEY, JSON.stringify(updated));
    } catch {
      // Non-fatal local storage error
    }
  }

  async getLocalPredictionHistory(): Promise<TrafficPredictionRecord[]> {
    try {
      const raw = await AsyncStorage.getItem(PREDICTION_HISTORY_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  async clearLocalPredictionHistory(): Promise<void> {
    await AsyncStorage.removeItem(PREDICTION_HISTORY_KEY);
  }
}

export const api = new GridlockApiClient();
