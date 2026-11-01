import { getDb } from '../db';
import { AppError } from '../middleware/errorHandler';
import { RoadSegmentTraffic } from '../models/trafficTypes';

export class TrafficService {
  async listTraffic(filters: {
    q?: string;
    category?: string;
    hour?: number;
  }): Promise<{
    items: RoadSegmentTraffic[];
    meta: {
      count: number;
      isSimulated: boolean;
      dataSource: string;
      notice: string;
    };
  }> {
    const items = await getDb().listTraffic(filters);
    const hasSimulated = items.some((i) => i.isSimulated);
    return {
      items,
      meta: {
        count: items.length,
        isSimulated: hasSimulated,
        dataSource: hasSimulated ? 'synthetic_sample' : 'observed_sensor',
        notice: hasSimulated
          ? 'Traffic intensities shown are historical/synthetic baseline samples for Delhi NCR corridors, not live loop-detector feeds.'
          : 'Live sensor observations.',
      },
    };
  }

  async getTrafficById(id: string): Promise<RoadSegmentTraffic> {
    const item = await getDb().getTrafficById(id);
    if (!item) {
      throw new AppError(`Traffic segment "${id}" not found`, 404, 'SEGMENT_NOT_FOUND');
    }
    return item;
  }

  async findNearby(
    lat: number,
    lng: number,
    radiusKm: number
  ): Promise<{
    items: RoadSegmentTraffic[];
    meta: { count: number; radiusKm: number; isSimulated: boolean };
  }> {
    const items = await getDb().findNearbyTraffic(lat, lng, radiusKm);
    return {
      items,
      meta: {
        count: items.length,
        radiusKm,
        isSimulated: items.some((i) => i.isSimulated),
      },
    };
  }
}

export const trafficService = new TrafficService();
