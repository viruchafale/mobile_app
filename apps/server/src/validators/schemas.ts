import { z } from 'zod';

const delhiLat = z.number().min(28.0).max(29.2);
const delhiLng = z.number().min(76.5).max(77.8);

export const trafficQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.enum(['low', 'moderate', 'heavy', 'severe']).optional(),
  hour: z.coerce.number().int().min(0).max(23).optional(),
});

export const nearbyTrafficQuerySchema = z.object({
  lat: z.coerce.number().min(28.0).max(29.2),
  lng: z.coerce.number().min(76.5).max(77.8),
  radiusKm: z.coerce.number().min(0.5).max(50).default(10),
});

export const createPredictionSchema = z.object({
  originName: z.string().trim().min(2).max(120),
  originLat: delhiLat,
  originLng: delhiLng,
  destinationName: z.string().trim().min(2).max(120),
  destinationLat: delhiLat,
  destinationLng: delhiLng,
  departureTime: z.string().datetime({ offset: true }).or(z.string().min(10)),
  weatherSeverity: z.number().min(0).max(1).optional(),
  hasIncident: z.boolean().optional(),
  horizons: z.array(z.number().int().min(0).max(720)).min(1).max(6).optional(),
});

export const compareRoutesSchema = z.object({
  originName: z.string().trim().min(2).max(120),
  originLat: delhiLat,
  originLng: delhiLng,
  destinationName: z.string().trim().min(2).max(120),
  destinationLat: delhiLat,
  destinationLng: delhiLng,
  departureTime: z.string().min(10).optional(),
  preference: z.enum(['fastest', 'lowest_congestion', 'shortest']).default('fastest'),
});

export const createIncidentSchema = z.object({
  category: z.enum([
    'accident',
    'road_closure',
    'construction',
    'waterlogging',
    'vehicle_breakdown',
    'heavy_congestion',
    'other_obstruction',
  ]),
  title: z.string().trim().min(4, 'Title must be at least 4 characters').max(140),
  description: z.string().trim().min(6, 'Description must be at least 6 characters').max(600),
  locationName: z.string().trim().min(2, 'Location name is required').max(140),
  latitude: delhiLat,
  longitude: delhiLng,
  severity: z.enum(['low', 'moderate', 'high', 'critical']).default('moderate'),
});

export const incidentQuerySchema = z.object({
  category: z
    .enum([
      'accident',
      'road_closure',
      'construction',
      'waterlogging',
      'vehicle_breakdown',
      'heavy_congestion',
      'other_obstruction',
    ])
    .optional(),
  status: z.enum(['active', 'verified', 'resolved']).optional(),
});
