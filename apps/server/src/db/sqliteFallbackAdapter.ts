import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import { DatabaseSync } from 'node:sqlite';
import {
  IncidentRecord,
  RoadSegmentTraffic,
  TrafficPredictionRecord,
} from '../models/trafficTypes';
import { haversineKm } from '../utils/geo';
import {
  DELHI_SEGMENTS,
  SAMPLE_INCIDENTS,
  loadRecentSyntheticObservations,
} from './seedData';
import {
  AnalyticsOverviewData,
  DatabaseAdapter,
  HotspotItem,
  HourlyCongestionPoint,
  IncidentCategoryStat,
  WeekdayCongestionPoint,
} from './types';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export class SqliteFallbackAdapter implements DatabaseAdapter {
  readonly mode = 'sqlite_local_fallback' as const;
  private db: DatabaseSync;
  private dbPath: string;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    this.db = new DatabaseSync(dbPath);
  }

  async init(): Promise<void> {
    this.db.exec(`
      PRAGMA foreign_keys = ON;

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE,
        display_name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'commuter',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS road_segments (
        id TEXT PRIMARY KEY,
        segment_code TEXT UNIQUE NOT NULL,
        name TEXT NOT NULL,
        corridor TEXT NOT NULL,
        city_zone TEXT NOT NULL,
        road_type TEXT NOT NULL,
        lanes INTEGER NOT NULL,
        speed_limit_kmh INTEGER NOT NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        data_source TEXT NOT NULL DEFAULT 'osm_derived_metadata'
      );

      CREATE TABLE IF NOT EXISTS traffic_observations (
        id TEXT PRIMARY KEY,
        road_segment_id TEXT NOT NULL REFERENCES road_segments(id) ON DELETE CASCADE,
        location_name TEXT NOT NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        observed_at TEXT NOT NULL,
        hour_of_day INTEGER NOT NULL,
        day_of_week INTEGER NOT NULL,
        avg_speed_kmh REAL NOT NULL,
        congestion_score REAL NOT NULL,
        congestion_category TEXT NOT NULL,
        data_source TEXT NOT NULL,
        is_simulated INTEGER NOT NULL DEFAULT 1
      );

      CREATE INDEX IF NOT EXISTS idx_obs_seg_time ON traffic_observations(road_segment_id, observed_at DESC);
      CREATE INDEX IF NOT EXISTS idx_obs_hour ON traffic_observations(hour_of_day);

      CREATE TABLE IF NOT EXISTS prediction_models (
        id TEXT PRIMARY KEY,
        model_name TEXT NOT NULL,
        version TEXT NOT NULL,
        algorithm TEXT NOT NULL,
        training_data_source TEXT NOT NULL,
        is_synthetic_training INTEGER NOT NULL DEFAULT 1,
        feature_names TEXT NOT NULL,
        metrics TEXT NOT NULL,
        trained_at TEXT NOT NULL,
        UNIQUE(model_name, version)
      );

      CREATE TABLE IF NOT EXISTS traffic_predictions (
        id TEXT PRIMARY KEY,
        origin_name TEXT NOT NULL,
        origin_lat REAL NOT NULL,
        origin_lng REAL NOT NULL,
        destination_name TEXT NOT NULL,
        destination_lat REAL NOT NULL,
        destination_lng REAL NOT NULL,
        departure_time TEXT NOT NULL,
        distance_km REAL NOT NULL,
        predicted_speed_kmh REAL NOT NULL,
        predicted_congestion_score REAL NOT NULL,
        predicted_category TEXT NOT NULL,
        estimated_duration_min REAL NOT NULL,
        expected_delay_min REAL NOT NULL,
        confidence_score REAL NOT NULL,
        horizons_json TEXT NOT NULL,
        factors_json TEXT NOT NULL,
        explanation TEXT NOT NULL,
        model_name TEXT NOT NULL,
        model_version TEXT NOT NULL,
        training_data_source TEXT NOT NULL,
        is_simulated INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS incidents (
        id TEXT PRIMARY KEY,
        category TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        location_name TEXT NOT NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        severity TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        is_sample INTEGER NOT NULL DEFAULT 0,
        reported_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    const segCount = (this.db.prepare('SELECT COUNT(*) AS cnt FROM road_segments').get() as { cnt: number }).cnt;
    if (segCount === 0) {
      const insertSeg = this.db.prepare(`
        INSERT INTO road_segments (
          id, segment_code, name, corridor, city_zone, road_type,
          lanes, speed_limit_kmh, latitude, longitude, data_source
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'osm_derived_metadata')
      `);
      for (const seg of DELHI_SEGMENTS) {
        insertSeg.run(
          seg.id,
          seg.segmentCode,
          seg.name,
          seg.corridor,
          seg.cityZone,
          seg.roadType,
          seg.lanes,
          seg.speedLimitKmh,
          seg.latitude,
          seg.longitude
        );
      }
    }

    const obsCount = (this.db.prepare('SELECT COUNT(*) AS cnt FROM traffic_observations').get() as { cnt: number }).cnt;
    if (obsCount === 0) {
      const observations = loadRecentSyntheticObservations(7);
      const insertObs = this.db.prepare(`
        INSERT INTO traffic_observations (
          id, road_segment_id, location_name, latitude, longitude,
          observed_at, hour_of_day, day_of_week, avg_speed_kmh,
          congestion_score, congestion_category, data_source, is_simulated
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      this.db.exec('BEGIN');
      try {
        for (const obs of observations) {
          const dt = new Date(obs.observedAt);
          insertObs.run(
            crypto.randomUUID(),
            obs.segmentId,
            obs.locationName,
            obs.latitude,
            obs.longitude,
            obs.observedAt,
            dt.getHours(),
            dt.getDay(),
            obs.avgSpeedKmh,
            obs.congestionScore,
            obs.congestionCategory,
            obs.dataSource,
            obs.isSimulated ? 1 : 0
          );
        }
        this.db.exec('COMMIT');
      } catch (err) {
        this.db.exec('ROLLBACK');
        throw err;
      }
    }

    const incCount = (this.db.prepare('SELECT COUNT(*) AS cnt FROM incidents').get() as { cnt: number }).cnt;
    if (incCount === 0) {
      const insertInc = this.db.prepare(`
        INSERT INTO incidents (
          id, category, title, description, location_name, latitude, longitude,
          severity, status, is_sample, reported_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const nowMs = Date.now();
      for (const inc of SAMPLE_INCIDENTS) {
        const ts = new Date(nowMs - inc.minutesAgo * 60 * 1000).toISOString();
        insertInc.run(
          inc.id,
          inc.category,
          inc.title,
          inc.description,
          inc.locationName,
          inc.latitude,
          inc.longitude,
          inc.severity,
          inc.status,
          inc.isSample ? 1 : 0,
          ts,
          ts
        );
      }
    }
  }

  async healthCheck(): Promise<{ ok: boolean; mode: string; details: string }> {
    const row = this.db.prepare('SELECT COUNT(*) AS cnt FROM road_segments').get() as { cnt: number };
    return {
      ok: true,
      mode: this.mode,
      details: `SQLite local persistence (${path.basename(this.dbPath)}, ${row.cnt} Delhi NCR segments)`,
    };
  }

  async close(): Promise<void> {
    this.db.close();
  }

  async listTraffic(filters: {
    q?: string;
    category?: string;
    hour?: number;
  }): Promise<RoadSegmentTraffic[]> {
    const segments = this.db.prepare('SELECT * FROM road_segments').all() as Array<Record<string, unknown>>;
    const obsStmt =
      filters.hour !== undefined
        ? this.db.prepare(
            'SELECT * FROM traffic_observations WHERE road_segment_id = ? AND hour_of_day = ? ORDER BY observed_at DESC LIMIT 1'
          )
        : this.db.prepare(
            'SELECT * FROM traffic_observations WHERE road_segment_id = ? ORDER BY observed_at DESC LIMIT 1'
          );

    let items: RoadSegmentTraffic[] = segments.map((s) => {
      const obs = (
        filters.hour !== undefined
          ? obsStmt.get(String(s.id), filters.hour)
          : obsStmt.get(String(s.id))
      ) as Record<string, unknown> | undefined;

      return {
        id: String(s.id),
        segmentCode: String(s.segment_code),
        name: String(s.name),
        corridor: String(s.corridor),
        cityZone: String(s.city_zone),
        roadType: String(s.road_type),
        lanes: Number(s.lanes),
        speedLimitKmh: Number(s.speed_limit_kmh),
        latitude: Number(s.latitude),
        longitude: Number(s.longitude),
        avgSpeedKmh: obs ? Number(obs.avg_speed_kmh) : Number(s.speed_limit_kmh) * 0.7,
        congestionScore: obs ? Number(obs.congestion_score) : 35,
        congestionCategory: (obs?.congestion_category as RoadSegmentTraffic['congestionCategory']) || 'moderate',
        observedAt: obs ? String(obs.observed_at) : new Date().toISOString(),
        dataSource: (obs?.data_source as RoadSegmentTraffic['dataSource']) || 'synthetic_sample',
        isSimulated: obs ? Boolean(obs.is_simulated) : true,
      };
    });

    if (filters.q) {
      const q = filters.q.toLowerCase();
      items = items.filter(
        (i) =>
          i.name.toLowerCase().includes(q) ||
          i.corridor.toLowerCase().includes(q) ||
          i.cityZone.toLowerCase().includes(q) ||
          i.segmentCode.toLowerCase().includes(q)
      );
    }
    if (filters.category) {
      items = items.filter((i) => i.congestionCategory === filters.category);
    }
    return items.sort((a, b) => b.congestionScore - a.congestionScore);
  }

  async getTrafficById(id: string): Promise<RoadSegmentTraffic | null> {
    const items = await this.listTraffic({});
    return items.find((i) => i.id === id || i.segmentCode === id) || null;
  }

  async findNearbyTraffic(
    lat: number,
    lng: number,
    radiusKm: number
  ): Promise<RoadSegmentTraffic[]> {
    const items = await this.listTraffic({});
    return items
      .map((item) => ({
        ...item,
        distanceKm: Math.round(haversineKm(lat, lng, item.latitude, item.longitude) * 100) / 100,
      }))
      .filter((item) => (item.distanceKm ?? 999) <= radiusKm)
      .sort((a, b) => (a.distanceKm || 0) - (b.distanceKm || 0));
  }

  async registerModelMetadata(metadata: Record<string, unknown>): Promise<void> {
    this.db
      .prepare(
        `INSERT INTO prediction_models (
          id, model_name, version, algorithm, training_data_source,
          is_synthetic_training, feature_names, metrics, trained_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(model_name, version) DO UPDATE SET
          metrics = excluded.metrics,
          trained_at = excluded.trained_at`
      )
      .run(
        crypto.randomUUID(),
        String(metadata.model_name || 'gridlock_delhi_ncr_xgb'),
        String(metadata.version || '1.0.0'),
        String(metadata.algorithm || 'XGBoost'),
        String(metadata.training_data_source || 'synthetic_simulation'),
        metadata.is_synthetic_training ? 1 : 0,
        JSON.stringify(metadata.feature_names || []),
        JSON.stringify(metadata.evaluation_metrics || {}),
        String(metadata.trained_at || new Date().toISOString())
      );
  }

  async savePrediction(
    record: Omit<TrafficPredictionRecord, 'id'> & { id?: string }
  ): Promise<TrafficPredictionRecord> {
    const id = record.id || crypto.randomUUID();
    this.db
      .prepare(
        `INSERT INTO traffic_predictions (
          id, origin_name, origin_lat, origin_lng, destination_name, destination_lat, destination_lng,
          departure_time, distance_km, predicted_speed_kmh, predicted_congestion_score, predicted_category,
          estimated_duration_min, expected_delay_min, confidence_score, horizons_json, factors_json,
          explanation, model_name, model_version, training_data_source, is_simulated, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        record.originName,
        record.originLat,
        record.originLng,
        record.destinationName,
        record.destinationLat,
        record.destinationLng,
        record.departureTime,
        record.distanceKm,
        record.predictedSpeedKmh,
        record.predictedCongestionScore,
        record.predictedCategory,
        record.estimatedDurationMin,
        record.expectedDelayMin,
        record.confidenceScore,
        JSON.stringify(record.horizons),
        JSON.stringify(record.influencingFactors),
        record.explanation,
        record.modelName,
        record.modelVersion,
        record.trainingDataSource,
        record.isSimulated ? 1 : 0,
        record.predictionTimestamp
      );
    return { ...record, id };
  }

  async getPredictionById(id: string): Promise<TrafficPredictionRecord | null> {
    const r = this.db
      .prepare('SELECT * FROM traffic_predictions WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    if (!r) return null;
    return {
      id: String(r.id),
      originName: String(r.origin_name),
      originLat: Number(r.origin_lat),
      originLng: Number(r.origin_lng),
      destinationName: String(r.destination_name),
      destinationLat: Number(r.destination_lat),
      destinationLng: Number(r.destination_lng),
      departureTime: String(r.departure_time),
      distanceKm: Number(r.distance_km),
      predictedSpeedKmh: Number(r.predicted_speed_kmh),
      predictedCongestionScore: Number(r.predicted_congestion_score),
      predictedCategory: r.predicted_category as TrafficPredictionRecord['predictedCategory'],
      estimatedDurationMin: Number(r.estimated_duration_min),
      expectedDelayMin: Number(r.expected_delay_min),
      confidenceScore: Number(r.confidence_score),
      horizons: JSON.parse(String(r.horizons_json)),
      influencingFactors: JSON.parse(String(r.factors_json)),
      explanation: String(r.explanation),
      modelName: String(r.model_name),
      modelVersion: String(r.model_version),
      trainingDataSource: String(r.training_data_source),
      isSimulated: Boolean(r.is_simulated),
      predictionTimestamp: String(r.created_at),
    };
  }

  private mapIncident(r: Record<string, unknown>): IncidentRecord {
    return {
      id: String(r.id),
      category: r.category as IncidentRecord['category'],
      title: String(r.title),
      description: String(r.description),
      locationName: String(r.location_name),
      latitude: Number(r.latitude),
      longitude: Number(r.longitude),
      severity: r.severity as IncidentRecord['severity'],
      status: r.status as IncidentRecord['status'],
      isSample: Boolean(r.is_sample),
      reportedAt: String(r.reported_at),
      updatedAt: String(r.updated_at),
    };
  }

  async listIncidents(filters: {
    category?: string;
    status?: string;
  }): Promise<IncidentRecord[]> {
    const conds: string[] = [];
    const params: string[] = [];
    if (filters.category) {
      conds.push('category = ?');
      params.push(filters.category);
    }
    if (filters.status) {
      conds.push('status = ?');
      params.push(filters.status);
    }
    const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
    const rows = this.db
      .prepare(`SELECT * FROM incidents ${where} ORDER BY reported_at DESC`)
      .all(...params) as Array<Record<string, unknown>>;
    return rows.map((r) => this.mapIncident(r));
  }

  async getIncidentById(id: string): Promise<IncidentRecord | null> {
    const r = this.db
      .prepare('SELECT * FROM incidents WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined;
    return r ? this.mapIncident(r) : null;
  }

  async createIncident(input: {
    category: IncidentRecord['category'];
    title: string;
    description: string;
    locationName: string;
    latitude: number;
    longitude: number;
    severity: IncidentRecord['severity'];
  }): Promise<IncidentRecord> {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO incidents (
          id, category, title, description, location_name, latitude, longitude,
          severity, status, is_sample, reported_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', 0, ?, ?)`
      )
      .run(
        id,
        input.category,
        input.title,
        input.description,
        input.locationName,
        input.latitude,
        input.longitude,
        input.severity,
        now,
        now
      );
    return {
      id,
      category: input.category,
      title: input.title,
      description: input.description,
      locationName: input.locationName,
      latitude: input.latitude,
      longitude: input.longitude,
      severity: input.severity,
      status: 'active',
      isSample: false,
      reportedAt: now,
      updatedAt: now,
    };
  }

  async getAnalyticsOverview(): Promise<AnalyticsOverviewData> {
    const segCnt = (this.db.prepare('SELECT COUNT(*) AS cnt FROM road_segments').get() as { cnt: number }).cnt;
    const obsAgg = this.db
      .prepare(
        `SELECT
          COUNT(*) AS total,
          SUM(CASE WHEN is_simulated = 1 THEN 1 ELSE 0 END) AS sim,
          SUM(CASE WHEN is_simulated = 0 THEN 1 ELSE 0 END) AS obs,
          AVG(congestion_score) AS avg_score,
          AVG(avg_speed_kmh) AS avg_speed
        FROM traffic_observations`
      )
      .get() as Record<string, number>;
    const incAgg = this.db
      .prepare(
        `SELECT
          SUM(CASE WHEN status != 'resolved' THEN 1 ELSE 0 END) AS active,
          SUM(CASE WHEN is_sample = 1 THEN 1 ELSE 0 END) AS sample_cnt,
          SUM(CASE WHEN is_sample = 0 THEN 1 ELSE 0 END) AS user_cnt
        FROM incidents`
      )
      .get() as Record<string, number>;
    const predCnt = (this.db.prepare('SELECT COUNT(*) AS cnt FROM traffic_predictions').get() as { cnt: number }).cnt;

    return {
      totalSegments: segCnt,
      totalObservations: obsAgg.total || 0,
      simulatedObservations: obsAgg.sim || 0,
      observedSensorCount: obsAgg.obs || 0,
      activeIncidents: incAgg.active || 0,
      sampleIncidents: incAgg.sample_cnt || 0,
      userIncidents: incAgg.user_cnt || 0,
      totalPredictionsLogged: predCnt,
      averageNetworkCongestion: Math.round((obsAgg.avg_score || 0) * 10) / 10,
      averageNetworkSpeedKmh: Math.round((obsAgg.avg_speed || 0) * 10) / 10,
    };
  }

  async getHourlyAndWeekdayCongestion(): Promise<{
    byHour: HourlyCongestionPoint[];
    byWeekday: WeekdayCongestionPoint[];
  }> {
    const hrRows = this.db
      .prepare(
        `SELECT hour_of_day AS hr, AVG(congestion_score) AS avg_score, AVG(avg_speed_kmh) AS avg_speed, COUNT(*) AS cnt
         FROM traffic_observations GROUP BY hour_of_day ORDER BY hour_of_day`
      )
      .all() as Array<Record<string, number>>;

    const dowRows = this.db
      .prepare(
        `SELECT day_of_week AS dow, AVG(congestion_score) AS avg_score, AVG(avg_speed_kmh) AS avg_speed, COUNT(*) AS cnt
         FROM traffic_observations GROUP BY day_of_week ORDER BY day_of_week`
      )
      .all() as Array<Record<string, number>>;

    return {
      byHour: hrRows.map((r) => ({
        hour: r.hr,
        avgCongestionScore: Math.round(r.avg_score * 10) / 10,
        avgSpeedKmh: Math.round(r.avg_speed * 10) / 10,
        sampleCount: r.cnt,
      })),
      byWeekday: dowRows.map((r) => ({
        dayOfWeek: r.dow,
        dayName: DAY_NAMES[r.dow] || 'Day',
        avgCongestionScore: Math.round(r.avg_score * 10) / 10,
        avgSpeedKmh: Math.round(r.avg_speed * 10) / 10,
        sampleCount: r.cnt,
      })),
    };
  }

  async getHotspots(limit = 8): Promise<HotspotItem[]> {
    const rows = this.db
      .prepare(
        `SELECT
          rs.id, rs.segment_code, rs.name, rs.corridor, rs.city_zone,
          rs.latitude, rs.longitude,
          AVG(obs.congestion_score) AS avg_score,
          MAX(obs.congestion_score) AS peak_score,
          AVG(obs.avg_speed_kmh) AS avg_speed,
          MAX(obs.is_simulated) AS is_simulated
        FROM road_segments rs
        JOIN traffic_observations obs ON obs.road_segment_id = rs.id
        GROUP BY rs.id
        ORDER BY avg_score DESC
        LIMIT ?`
      )
      .all(limit) as Array<Record<string, unknown>>;

    return rows.map((r) => ({
      segmentId: String(r.id),
      segmentCode: String(r.segment_code),
      name: String(r.name),
      corridor: String(r.corridor),
      cityZone: String(r.city_zone),
      latitude: Number(r.latitude),
      longitude: Number(r.longitude),
      avgCongestionScore: Math.round(Number(r.avg_score) * 10) / 10,
      peakCongestionScore: Math.round(Number(r.peak_score) * 10) / 10,
      avgSpeedKmh: Math.round(Number(r.avg_speed) * 10) / 10,
      isSimulated: Boolean(r.is_simulated),
    }));
  }

  async getIncidentStats(): Promise<IncidentCategoryStat[]> {
    const rows = this.db
      .prepare('SELECT category, COUNT(*) AS cnt FROM incidents GROUP BY category ORDER BY cnt DESC')
      .all() as Array<{ category: string; cnt: number }>;
    return rows.map((r) => ({ category: r.category, count: r.cnt }));
  }
}
