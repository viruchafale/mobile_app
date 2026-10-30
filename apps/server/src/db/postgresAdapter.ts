import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
import { env } from '../config/env';
import {
  IncidentRecord,
  RoadSegmentTraffic,
  TrafficPredictionRecord,
} from '../models/trafficTypes';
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

export class PostgresPostgisAdapter implements DatabaseAdapter {
  readonly mode = 'postgres_postgis' as const;
  private pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({
      connectionString,
      connectionTimeoutMillis: 2500,
    });
  }

  async init(): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('SELECT 1');
      const schemaPath = path.resolve(
        __dirname,
        '../../../../database/migrations/001_init_postgis.sql'
      );
      if (fs.existsSync(schemaPath)) {
        const sql = fs.readFileSync(schemaPath, 'utf-8');
        await client.query(sql);
      }

      const { rows: segCountRows } = await client.query(
        'SELECT COUNT(*)::int AS cnt FROM road_segments'
      );
      if (segCountRows[0].cnt === 0) {
        for (const seg of DELHI_SEGMENTS) {
          await client.query(
            `INSERT INTO road_segments (
              id, segment_code, name, corridor, city_zone, road_type,
              lanes, speed_limit_kmh, latitude, longitude, location, data_source
            ) VALUES (
              $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
              ST_SetSRID(ST_MakePoint($10, $9), 4326)::geography, 'osm_derived_metadata'
            ) ON CONFLICT (segment_code) DO NOTHING`,
            [
              seg.id,
              seg.segmentCode,
              seg.name,
              seg.corridor,
              seg.cityZone,
              seg.roadType,
              seg.lanes,
              seg.speedLimitKmh,
              seg.latitude,
              seg.longitude,
            ]
          );
        }
      }

      const { rows: obsCountRows } = await client.query(
        'SELECT COUNT(*)::int AS cnt FROM traffic_observations'
      );
      if (obsCountRows[0].cnt === 0) {
        const observations = loadRecentSyntheticObservations(7);
        for (const obs of observations) {
          await client.query(
            `INSERT INTO traffic_observations (
              road_segment_id, location_name, latitude, longitude, location,
              observed_at, avg_speed_kmh, congestion_score, congestion_category,
              data_source, is_simulated
            ) VALUES (
              $1, $2, $3, $4, ST_SetSRID(ST_MakePoint($4, $3), 4326)::geography,
              $5, $6, $7, $8, $9, $10
            )`,
            [
              obs.segmentId,
              obs.locationName,
              obs.latitude,
              obs.longitude,
              obs.observedAt,
              obs.avgSpeedKmh,
              obs.congestionScore,
              obs.congestionCategory,
              obs.dataSource,
              obs.isSimulated,
            ]
          );
        }
      }

      const { rows: incCountRows } = await client.query(
        'SELECT COUNT(*)::int AS cnt FROM incidents'
      );
      if (incCountRows[0].cnt === 0) {
        for (const inc of SAMPLE_INCIDENTS) {
          await client.query(
            `INSERT INTO incidents (
              id, category, title, description, location_name, latitude, longitude,
              location, severity, status, is_sample, reported_at
            ) VALUES (
              $1, $2, $3, $4, $5, $6, $7,
              ST_SetSRID(ST_MakePoint($7, $6), 4326)::geography,
              $8, $9, $10, NOW() - ($11 * INTERVAL '1 minute')
            ) ON CONFLICT (id) DO NOTHING`,
            [
              inc.id,
              inc.category,
              inc.title,
              inc.description,
              inc.locationName,
              inc.latitude,
              inc.longitude,
              inc.severity,
              inc.status,
              inc.isSample,
              inc.minutesAgo,
            ]
          );
        }
      }
    } finally {
      client.release();
    }
  }

  async healthCheck(): Promise<{ ok: boolean; mode: string; details: string }> {
    const res = await this.pool.query('SELECT PostGIS_Version() AS pgis');
    return {
      ok: true,
      mode: this.mode,
      details: `PostgreSQL + PostGIS (${res.rows[0]?.pgis || 'connected'})`,
    };
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  async listTraffic(filters: {
    q?: string;
    category?: string;
    hour?: number;
  }): Promise<RoadSegmentTraffic[]> {
    const hourFilter = filters.hour;
    const sql = `
      SELECT DISTINCT ON (rs.id)
        rs.id, rs.segment_code, rs.name, rs.corridor, rs.city_zone, rs.road_type,
        rs.lanes, rs.speed_limit_kmh, rs.latitude, rs.longitude,
        COALESCE(obs.avg_speed_kmh, rs.speed_limit_kmh * 0.7) AS avg_speed_kmh,
        COALESCE(obs.congestion_score, 35.0) AS congestion_score,
        COALESCE(obs.congestion_category, 'moderate') AS congestion_category,
        COALESCE(obs.observed_at, NOW()) AS observed_at,
        COALESCE(obs.data_source, 'synthetic_sample') AS data_source,
        COALESCE(obs.is_simulated, TRUE) AS is_simulated
      FROM road_segments rs
      LEFT JOIN traffic_observations obs
        ON obs.road_segment_id = rs.id
        ${hourFilter !== undefined ? 'AND EXTRACT(HOUR FROM obs.observed_at) = $1' : ''}
      ORDER BY rs.id, obs.observed_at DESC NULLS LAST
    `;
    const params = hourFilter !== undefined ? [hourFilter] : [];
    const { rows } = await this.pool.query(sql, params);

    let items: RoadSegmentTraffic[] = rows.map((r) => ({
      id: r.id,
      segmentCode: r.segment_code,
      name: r.name,
      corridor: r.corridor,
      cityZone: r.city_zone,
      roadType: r.road_type,
      lanes: Number(r.lanes),
      speedLimitKmh: Number(r.speed_limit_kmh),
      latitude: Number(r.latitude),
      longitude: Number(r.longitude),
      avgSpeedKmh: Number(r.avg_speed_kmh),
      congestionScore: Number(r.congestion_score),
      congestionCategory: r.congestion_category,
      observedAt: new Date(r.observed_at).toISOString(),
      dataSource: r.data_source,
      isSimulated: Boolean(r.is_simulated),
    }));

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
    const sql = `
      SELECT DISTINCT ON (rs.id)
        rs.id, rs.segment_code, rs.name, rs.corridor, rs.city_zone, rs.road_type,
        rs.lanes, rs.speed_limit_kmh, rs.latitude, rs.longitude,
        COALESCE(obs.avg_speed_kmh, rs.speed_limit_kmh * 0.7) AS avg_speed_kmh,
        COALESCE(obs.congestion_score, 35.0) AS congestion_score,
        COALESCE(obs.congestion_category, 'moderate') AS congestion_category,
        COALESCE(obs.observed_at, NOW()) AS observed_at,
        COALESCE(obs.data_source, 'synthetic_sample') AS data_source,
        COALESCE(obs.is_simulated, TRUE) AS is_simulated,
        ST_Distance(rs.location, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography) / 1000.0 AS distance_km
      FROM road_segments rs
      LEFT JOIN traffic_observations obs ON obs.road_segment_id = rs.id
      WHERE ST_DWithin(rs.location, ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography, $3 * 1000.0)
      ORDER BY rs.id, obs.observed_at DESC NULLS LAST
    `;
    const { rows } = await this.pool.query(sql, [lat, lng, radiusKm]);
    return rows
      .map((r) => ({
        id: r.id,
        segmentCode: r.segment_code,
        name: r.name,
        corridor: r.corridor,
        cityZone: r.city_zone,
        roadType: r.road_type,
        lanes: Number(r.lanes),
        speedLimitKmh: Number(r.speed_limit_kmh),
        latitude: Number(r.latitude),
        longitude: Number(r.longitude),
        avgSpeedKmh: Number(r.avg_speed_kmh),
        congestionScore: Number(r.congestion_score),
        congestionCategory: r.congestion_category,
        observedAt: new Date(r.observed_at).toISOString(),
        dataSource: r.data_source,
        isSimulated: Boolean(r.is_simulated),
        distanceKm: Math.round(Number(r.distance_km) * 100) / 100,
      }))
      .sort((a, b) => (a.distanceKm || 0) - (b.distanceKm || 0));
  }

  async registerModelMetadata(metadata: Record<string, unknown>): Promise<void> {
    await this.pool.query(
      `INSERT INTO prediction_models (
        model_name, version, algorithm, training_data_source,
        is_synthetic_training, feature_names, metrics, trained_at, is_active
      ) VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, TRUE)
      ON CONFLICT (model_name, version) DO UPDATE SET
        metrics = EXCLUDED.metrics,
        trained_at = EXCLUDED.trained_at,
        is_active = TRUE`,
      [
        metadata.model_name,
        metadata.version,
        metadata.algorithm,
        metadata.training_data_source,
        Boolean(metadata.is_synthetic_training),
        JSON.stringify(metadata.feature_names || []),
        JSON.stringify(metadata.evaluation_metrics || {}),
        metadata.trained_at || new Date().toISOString(),
      ]
    );
  }

  async savePrediction(
    record: Omit<TrafficPredictionRecord, 'id'> & { id?: string }
  ): Promise<TrafficPredictionRecord> {
    const id = record.id || crypto.randomUUID();
    await this.pool.query(
      `INSERT INTO traffic_predictions (
        id, origin_name, origin_lat, origin_lng, destination_name, destination_lat, destination_lng,
        origin_point, destination_point, departure_time, horizon_minutes,
        predicted_speed_kmh, predicted_congestion_score, predicted_category,
        estimated_duration_min, expected_delay_min, confidence_score,
        influencing_factors, explanation, is_simulated
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7,
        ST_SetSRID(ST_MakePoint($4, $3), 4326)::geography,
        ST_SetSRID(ST_MakePoint($7, $6), 4326)::geography,
        $8, 0, $9, $10, $11, $12, $13, $14, $15::jsonb, $16, $17
      )`,
      [
        id,
        record.originName,
        record.originLat,
        record.originLng,
        record.destinationName,
        record.destinationLat,
        record.destinationLng,
        record.departureTime,
        record.predictedSpeedKmh,
        record.predictedCongestionScore,
        record.predictedCategory,
        record.estimatedDurationMin,
        record.expectedDelayMin,
        record.confidenceScore,
        JSON.stringify({
          factors: record.influencingFactors,
          horizons: record.horizons,
          distanceKm: record.distanceKm,
          modelName: record.modelName,
          modelVersion: record.modelVersion,
          trainingDataSource: record.trainingDataSource,
        }),
        record.explanation,
        record.isSimulated,
      ]
    );
    return { ...record, id };
  }

  async getPredictionById(id: string): Promise<TrafficPredictionRecord | null> {
    const { rows } = await this.pool.query(
      'SELECT * FROM traffic_predictions WHERE id = $1',
      [id]
    );
    if (rows.length === 0) return null;
    const r = rows[0];
    const meta = r.influencing_factors || {};
    return {
      id: r.id,
      originName: r.origin_name,
      originLat: Number(r.origin_lat),
      originLng: Number(r.origin_lng),
      destinationName: r.destination_name,
      destinationLat: Number(r.destination_lat),
      destinationLng: Number(r.destination_lng),
      departureTime: new Date(r.departure_time).toISOString(),
      distanceKm: Number(meta.distanceKm || 0),
      predictedSpeedKmh: Number(r.predicted_speed_kmh),
      predictedCongestionScore: Number(r.predicted_congestion_score),
      predictedCategory: r.predicted_category,
      estimatedDurationMin: Number(r.estimated_duration_min),
      expectedDelayMin: Number(r.expected_delay_min),
      confidenceScore: Number(r.confidence_score),
      horizons: meta.horizons || [],
      influencingFactors: meta.factors || [],
      explanation: r.explanation || '',
      modelName: meta.modelName || 'gridlock_delhi_ncr_xgb',
      modelVersion: meta.modelVersion || '1.0.0',
      trainingDataSource: meta.trainingDataSource || 'synthetic_simulation',
      isSimulated: Boolean(r.is_simulated),
      predictionTimestamp: new Date(r.created_at).toISOString(),
    };
  }

  async listIncidents(filters: {
    category?: string;
    status?: string;
  }): Promise<IncidentRecord[]> {
    const conds: string[] = [];
    const params: unknown[] = [];
    if (filters.category) {
      params.push(filters.category);
      conds.push(`category = $${params.length}`);
    }
    if (filters.status) {
      params.push(filters.status);
      conds.push(`status = $${params.length}`);
    }
    const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
    const { rows } = await this.pool.query(
      `SELECT * FROM incidents ${where} ORDER BY reported_at DESC`,
      params
    );
    return rows.map((r) => ({
      id: r.id,
      category: r.category,
      title: r.title,
      description: r.description,
      locationName: r.location_name,
      latitude: Number(r.latitude),
      longitude: Number(r.longitude),
      severity: r.severity,
      status: r.status,
      isSample: Boolean(r.is_sample),
      reportedAt: new Date(r.reported_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    }));
  }

  async getIncidentById(id: string): Promise<IncidentRecord | null> {
    const { rows } = await this.pool.query('SELECT * FROM incidents WHERE id = $1', [id]);
    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      id: r.id,
      category: r.category,
      title: r.title,
      description: r.description,
      locationName: r.location_name,
      latitude: Number(r.latitude),
      longitude: Number(r.longitude),
      severity: r.severity,
      status: r.status,
      isSample: Boolean(r.is_sample),
      reportedAt: new Date(r.reported_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    };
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
    const { rows } = await this.pool.query(
      `INSERT INTO incidents (
        id, category, title, description, location_name, latitude, longitude,
        location, severity, status, is_sample
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7,
        ST_SetSRID(ST_MakePoint($7, $6), 4326)::geography,
        $8, 'active', FALSE
      ) RETURNING *`,
      [
        id,
        input.category,
        input.title,
        input.description,
        input.locationName,
        input.latitude,
        input.longitude,
        input.severity,
      ]
    );
    const r = rows[0];
    return {
      id: r.id,
      category: r.category,
      title: r.title,
      description: r.description,
      locationName: r.location_name,
      latitude: Number(r.latitude),
      longitude: Number(r.longitude),
      severity: r.severity,
      status: r.status,
      isSample: Boolean(r.is_sample),
      reportedAt: new Date(r.reported_at).toISOString(),
      updatedAt: new Date(r.updated_at).toISOString(),
    };
  }

  async getAnalyticsOverview(): Promise<AnalyticsOverviewData> {
    const [segRes, obsRes, incRes, predRes] = await Promise.all([
      this.pool.query('SELECT COUNT(*)::int AS cnt FROM road_segments'),
      this.pool.query(`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE is_simulated = TRUE)::int AS sim,
          COUNT(*) FILTER (WHERE is_simulated = FALSE)::int AS obs,
          COALESCE(AVG(congestion_score), 0) AS avg_score,
          COALESCE(AVG(avg_speed_kmh), 0) AS avg_speed
        FROM traffic_observations
      `),
      this.pool.query(`
        SELECT
          COUNT(*) FILTER (WHERE status != 'resolved')::int AS active,
          COUNT(*) FILTER (WHERE is_sample = TRUE)::int AS sample_cnt,
          COUNT(*) FILTER (WHERE is_sample = FALSE)::int AS user_cnt
        FROM incidents
      `),
      this.pool.query('SELECT COUNT(*)::int AS cnt FROM traffic_predictions'),
    ]);

    return {
      totalSegments: segRes.rows[0].cnt,
      totalObservations: obsRes.rows[0].total,
      simulatedObservations: obsRes.rows[0].sim,
      observedSensorCount: obsRes.rows[0].obs,
      activeIncidents: incRes.rows[0].active,
      sampleIncidents: incRes.rows[0].sample_cnt,
      userIncidents: incRes.rows[0].user_cnt,
      totalPredictionsLogged: predRes.rows[0].cnt,
      averageNetworkCongestion: Math.round(Number(obsRes.rows[0].avg_score) * 10) / 10,
      averageNetworkSpeedKmh: Math.round(Number(obsRes.rows[0].avg_speed) * 10) / 10,
    };
  }

  async getHourlyAndWeekdayCongestion(): Promise<{
    byHour: HourlyCongestionPoint[];
    byWeekday: WeekdayCongestionPoint[];
  }> {
    const [hrRes, dowRes] = await Promise.all([
      this.pool.query(`
        SELECT
          EXTRACT(HOUR FROM observed_at)::int AS hr,
          AVG(congestion_score) AS avg_score,
          AVG(avg_speed_kmh) AS avg_speed,
          COUNT(*)::int AS cnt
        FROM traffic_observations
        GROUP BY hr
        ORDER BY hr
      `),
      this.pool.query(`
        SELECT
          EXTRACT(DOW FROM observed_at)::int AS dow,
          AVG(congestion_score) AS avg_score,
          AVG(avg_speed_kmh) AS avg_speed,
          COUNT(*)::int AS cnt
        FROM traffic_observations
        GROUP BY dow
        ORDER BY dow
      `),
    ]);

    return {
      byHour: hrRes.rows.map((r) => ({
        hour: Number(r.hr),
        avgCongestionScore: Math.round(Number(r.avg_score) * 10) / 10,
        avgSpeedKmh: Math.round(Number(r.avg_speed) * 10) / 10,
        sampleCount: Number(r.cnt),
      })),
      byWeekday: dowRes.rows.map((r) => ({
        dayOfWeek: Number(r.dow),
        dayName: DAY_NAMES[Number(r.dow)] || 'Day',
        avgCongestionScore: Math.round(Number(r.avg_score) * 10) / 10,
        avgSpeedKmh: Math.round(Number(r.avg_speed) * 10) / 10,
        sampleCount: Number(r.cnt),
      })),
    };
  }

  async getHotspots(limit = 8): Promise<HotspotItem[]> {
    const { rows } = await this.pool.query(
      `
      SELECT
        rs.id, rs.segment_code, rs.name, rs.corridor, rs.city_zone,
        rs.latitude, rs.longitude,
        AVG(obs.congestion_score) AS avg_score,
        MAX(obs.congestion_score) AS peak_score,
        AVG(obs.avg_speed_kmh) AS avg_speed,
        BOOL_OR(obs.is_simulated) AS is_simulated
      FROM road_segments rs
      JOIN traffic_observations obs ON obs.road_segment_id = rs.id
      GROUP BY rs.id
      ORDER BY avg_score DESC
      LIMIT $1
      `,
      [limit]
    );
    return rows.map((r) => ({
      segmentId: r.id,
      segmentCode: r.segment_code,
      name: r.name,
      corridor: r.corridor,
      cityZone: r.city_zone,
      latitude: Number(r.latitude),
      longitude: Number(r.longitude),
      avgCongestionScore: Math.round(Number(r.avg_score) * 10) / 10,
      peakCongestionScore: Math.round(Number(r.peak_score) * 10) / 10,
      avgSpeedKmh: Math.round(Number(r.avg_speed) * 10) / 10,
      isSimulated: Boolean(r.is_simulated),
    }));
  }

  async getIncidentStats(): Promise<IncidentCategoryStat[]> {
    const { rows } = await this.pool.query(`
      SELECT category, COUNT(*)::int AS cnt
      FROM incidents
      GROUP BY category
      ORDER BY cnt DESC
    `);
    return rows.map((r) => ({ category: r.category, count: Number(r.cnt) }));
  }
}
