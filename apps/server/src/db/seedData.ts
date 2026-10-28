import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env';
import { scoreToCategory } from '../utils/geo';

export interface SeedSegment {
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
}

export const DELHI_SEGMENTS: SeedSegment[] = [
  { id: '10000000-0000-0000-0000-000000000001', segmentCode: 'DEL-CP-01', name: 'Connaught Place Outer Circle', corridor: 'Central Delhi', cityZone: 'New Delhi', roadType: 'arterial', lanes: 4, speedLimitKmh: 50, latitude: 28.6315, longitude: 77.2167 },
  { id: '10000000-0000-0000-0000-000000000002', segmentCode: 'DEL-ITO-02', name: 'ITO Crossing (Vikas Marg)', corridor: 'Central-East Link', cityZone: 'Central Delhi', roadType: 'arterial', lanes: 6, speedLimitKmh: 50, latitude: 28.6289, longitude: 77.2414 },
  { id: '10000000-0000-0000-0000-000000000003', segmentCode: 'DEL-DK-03', name: 'Dhaula Kuan Interchange', corridor: 'NH-48 / Ring Road', cityZone: 'South West Delhi', roadType: 'ring_road', lanes: 8, speedLimitKmh: 70, latitude: 28.5919, longitude: 77.1617 },
  { id: '10000000-0000-0000-0000-000000000004', segmentCode: 'DEL-AIIMS-04', name: 'AIIMS Flyover Loop', corridor: 'Aurobindo Marg / Ring Road', cityZone: 'South Delhi', roadType: 'ring_road', lanes: 6, speedLimitKmh: 60, latitude: 28.5672, longitude: 77.2100 },
  { id: '10000000-0000-0000-0000-000000000005', segmentCode: 'DEL-ASH-05', name: 'Ashram Chowk Junction', corridor: 'Ring Road / Mathura Rd', cityZone: 'South East Delhi', roadType: 'ring_road', lanes: 6, speedLimitKmh: 60, latitude: 28.5718, longitude: 77.2591 },
  { id: '10000000-0000-0000-0000-000000000006', segmentCode: 'DEL-KG-06', name: 'Kashmere Gate ISBT', corridor: 'Outer Ring Road', cityZone: 'North Delhi', roadType: 'ring_road', lanes: 6, speedLimitKmh: 60, latitude: 28.6675, longitude: 77.2282 },
  { id: '10000000-0000-0000-0000-000000000007', segmentCode: 'DEL-AV-07', name: 'Anand Vihar ISBT Crossing', corridor: 'Road No 56 / NH-24 Link', cityZone: 'East Delhi', roadType: 'arterial', lanes: 6, speedLimitKmh: 50, latitude: 28.6469, longitude: 77.3160 },
  { id: '10000000-0000-0000-0000-000000000008', segmentCode: 'GGN-CC-08', name: 'Cyber City DLF Phase II (NH-48)', corridor: 'Delhi-Gurugram Expressway', cityZone: 'Gurugram', roadType: 'expressway', lanes: 8, speedLimitKmh: 80, latitude: 28.4950, longitude: 77.0895 },
  { id: '10000000-0000-0000-0000-000000000009', segmentCode: 'GGN-RC-09', name: 'Rajiv Chowk Gurugram', corridor: 'NH-48 Expressway', cityZone: 'Gurugram', roadType: 'expressway', lanes: 8, speedLimitKmh: 80, latitude: 28.4472, longitude: 77.0326 },
  { id: '10000000-0000-0000-0000-000000000010', segmentCode: 'NOI-DND-10', name: 'DND Flyway Toll Plaza', corridor: 'Noida Link Expressway', cityZone: 'Noida', roadType: 'expressway', lanes: 8, speedLimitKmh: 80, latitude: 28.5735, longitude: 77.3025 },
  { id: '10000000-0000-0000-0000-000000000011', segmentCode: 'NOI-S18-11', name: 'Noida Sector 18 / Film City', corridor: 'Dadri Main Road', cityZone: 'Noida', roadType: 'arterial', lanes: 6, speedLimitKmh: 60, latitude: 28.5708, longitude: 77.3261 },
  { id: '10000000-0000-0000-0000-000000000012', segmentCode: 'DEL-AK-12', name: 'Akshardham Flyover', corridor: 'NH-9 / Noida Link', cityZone: 'East Delhi', roadType: 'expressway', lanes: 8, speedLimitKmh: 70, latitude: 28.6127, longitude: 77.2773 },
  { id: '10000000-0000-0000-0000-000000000013', segmentCode: 'DEL-MAH-13', name: 'Mahipalpur Chowk (IGI Airport)', corridor: 'NH-48', cityZone: 'South West Delhi', roadType: 'expressway', lanes: 8, speedLimitKmh: 70, latitude: 28.5476, longitude: 77.1190 },
  { id: '10000000-0000-0000-0000-000000000014', segmentCode: 'DEL-MOO-14', name: 'Moolchand Underpass', corridor: 'Lala Lajpat Rai Marg / Ring Rd', cityZone: 'South Delhi', roadType: 'ring_road', lanes: 6, speedLimitKmh: 60, latitude: 28.5641, longitude: 77.2342 },
  { id: '10000000-0000-0000-0000-000000000015', segmentCode: 'DEL-KB-15', name: 'Karol Bagh Pusa Road', corridor: 'Pusa Road', cityZone: 'Central Delhi', roadType: 'sub_arterial', lanes: 4, speedLimitKmh: 45, latitude: 28.6442, longitude: 77.1886 },
  { id: '10000000-0000-0000-0000-000000000016', segmentCode: 'DEL-PB-16', name: 'Punjabi Bagh Crossing', corridor: 'Ring Road / Rohtak Rd', cityZone: 'West Delhi', roadType: 'ring_road', lanes: 6, speedLimitKmh: 60, latitude: 28.6686, longitude: 77.1292 },
  { id: '10000000-0000-0000-0000-000000000017', segmentCode: 'DEL-DWK-17', name: 'Dwarka Mor Metro Junction', corridor: 'Najafgarh Road', cityZone: 'South West Delhi', roadType: 'arterial', lanes: 4, speedLimitKmh: 50, latitude: 28.6193, longitude: 77.0332 },
  { id: '10000000-0000-0000-0000-000000000018', segmentCode: 'DEL-ROH-18', name: 'Rohini Sector 18 Outer Ring', corridor: 'Outer Ring Road', cityZone: 'North West Delhi', roadType: 'ring_road', lanes: 6, speedLimitKmh: 60, latitude: 28.7383, longitude: 77.1394 },
  { id: '10000000-0000-0000-0000-000000000019', segmentCode: 'FBD-BAD-19', name: 'Badarpur Border Tollway', corridor: 'Mathura Road / NH-19', cityZone: 'Faridabad', roadType: 'expressway', lanes: 6, speedLimitKmh: 70, latitude: 28.4931, longitude: 77.3029 },
  { id: '10000000-0000-0000-0000-000000000020', segmentCode: 'DEL-GHZ-20', name: 'Ghazipur Border (NH-9)', corridor: 'Delhi-Meerut Expressway', cityZone: 'East Delhi', roadType: 'expressway', lanes: 10, speedLimitKmh: 80, latitude: 28.6275, longitude: 77.3340 },
];

export const SAMPLE_INCIDENTS = [
  {
    id: '20000000-0000-0000-0000-000000000001',
    category: 'heavy_congestion' as const,
    title: 'Peak bottleneck near ITO Crossing',
    description: 'Sample report: slow-moving southbound traffic approaching Vikas Marg signal.',
    locationName: 'ITO Crossing',
    latitude: 28.6289,
    longitude: 77.2414,
    severity: 'high' as const,
    status: 'verified' as const,
    isSample: true,
    minutesAgo: 45,
  },
  {
    id: '20000000-0000-0000-0000-000000000002',
    category: 'construction' as const,
    title: 'Metro pillar utility diversion',
    description: 'Sample report: single lane barricaded near Ashram Mathura Road merge.',
    locationName: 'Ashram Chowk',
    latitude: 28.5718,
    longitude: 77.2591,
    severity: 'moderate' as const,
    status: 'active' as const,
    isSample: true,
    minutesAgo: 120,
  },
  {
    id: '20000000-0000-0000-0000-000000000003',
    category: 'waterlogging' as const,
    title: 'Drainage pooling on service lane',
    description: 'Sample report: water accumulation slowing left-turn traffic near Dhaula Kuan.',
    locationName: 'Dhaula Kuan',
    latitude: 28.5919,
    longitude: 77.1617,
    severity: 'high' as const,
    status: 'active' as const,
    isSample: true,
    minutesAgo: 180,
  },
  {
    id: '20000000-0000-0000-0000-000000000004',
    category: 'vehicle_breakdown' as const,
    title: 'Stalled truck on NH-48 ramp',
    description: 'Sample report: heavy vehicle stalled on Cyber City exit ramp.',
    locationName: 'Cyber City NH-48',
    latitude: 28.4950,
    longitude: 77.0895,
    severity: 'moderate' as const,
    status: 'active' as const,
    isSample: true,
    minutesAgo: 90,
  },
];

export interface SyntheticObservationSeed {
  segmentId: string;
  segmentCode: string;
  locationName: string;
  latitude: number;
  longitude: number;
  observedAt: string;
  avgSpeedKmh: number;
  congestionScore: number;
  congestionCategory: 'low' | 'moderate' | 'heavy' | 'severe';
  dataSource: 'synthetic_sample';
  isSimulated: boolean;
}

export function loadRecentSyntheticObservations(maxDays = 7): SyntheticObservationSeed[] {
  const segByCode = new Map(DELHI_SEGMENTS.map((s) => [s.segmentCode, s]));
  const csvPath = path.join(env.mlDir, 'data', 'delhi_ncr_traffic_synthetic.csv');

  if (fs.existsSync(csvPath)) {
    const raw = fs.readFileSync(csvPath, 'utf-8').trim().split('\n');
    const header = raw[0].split(',');
    const idx = {
      ts: header.indexOf('timestamp'),
      code: header.indexOf('segment_code'),
      speed: header.indexOf('avg_speed_kmh'),
      score: header.indexOf('congestion_score'),
      cat: header.indexOf('congestion_category'),
    };
    const cutoffRows = raw.slice(Math.max(1, raw.length - maxDays * 24 * 20));
    const results: SyntheticObservationSeed[] = [];

    for (const line of cutoffRows) {
      if (!line) continue;
      const cols = line.split(',');
      const code = cols[idx.code];
      const seg = segByCode.get(code);
      if (!seg) continue;
      const score = Number(cols[idx.score]);
      const speed = Number(cols[idx.speed]);
      results.push({
        segmentId: seg.id,
        segmentCode: seg.segmentCode,
        locationName: seg.name,
        latitude: seg.latitude,
        longitude: seg.longitude,
        observedAt: cols[idx.ts],
        avgSpeedKmh: speed,
        congestionScore: score,
        congestionCategory: (cols[idx.cat] as SyntheticObservationSeed['congestionCategory']) || scoreToCategory(score),
        dataSource: 'synthetic_sample',
        isSimulated: true,
      });
    }
    if (results.length > 0) return results;
  }

  // Fallback deterministic sample generation if CSV not present
  const now = new Date();
  const rows: SyntheticObservationSeed[] = [];
  for (let d = maxDays - 1; d >= 0; d--) {
    for (let h = 0; h < 24; h++) {
      const ts = new Date(now.getTime() - (d * 24 + (23 - h)) * 3600 * 1000);
      const isPeak = (h >= 8 && h <= 11) || (h >= 17 && h <= 20);
      for (let i = 0; i < DELHI_SEGMENTS.length; i++) {
        const seg = DELHI_SEGMENTS[i];
        const baseScore = isPeak ? 66 + (i % 5) * 5 : 24 + (i % 4) * 6;
        const score = Math.min(95, Math.max(10, baseScore));
        const speed = Math.max(10, Math.round(seg.speedLimitKmh * (1 - score / 125) * 10) / 10);
        rows.push({
          segmentId: seg.id,
          segmentCode: seg.segmentCode,
          locationName: seg.name,
          latitude: seg.latitude,
          longitude: seg.longitude,
          observedAt: ts.toISOString(),
          avgSpeedKmh: speed,
          congestionScore: score,
          congestionCategory: scoreToCategory(score),
          dataSource: 'synthetic_sample',
          isSimulated: true,
        });
      }
    }
  }
  return rows;
}
