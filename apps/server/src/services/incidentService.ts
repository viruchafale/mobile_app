import { getDb } from '../db';
import { AppError } from '../middleware/errorHandler';
import { IncidentRecord } from '../models/trafficTypes';

export class IncidentService {
  async listIncidents(filters: {
    category?: string;
    status?: string;
  }): Promise<{
    items: IncidentRecord[];
    meta: { count: number; sampleCount: number; communityCount: number };
  }> {
    const items = await getDb().listIncidents(filters);
    const sampleCount = items.filter((i) => i.isSample).length;
    return {
      items,
      meta: {
        count: items.length,
        sampleCount,
        communityCount: items.length - sampleCount,
      },
    };
  }

  async getIncidentById(id: string): Promise<IncidentRecord> {
    const item = await getDb().getIncidentById(id);
    if (!item) {
      throw new AppError(`Incident "${id}" not found`, 404, 'INCIDENT_NOT_FOUND');
    }
    return item;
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
    return getDb().createIncident(input);
  }
}

export const incidentService = new IncidentService();
