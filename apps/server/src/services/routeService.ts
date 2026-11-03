import { env } from '../config/env';
import { RouteAlternative } from '../models/trafficTypes';
import { haversineKm, scoreToCategory } from '../utils/geo';
import { predictionService } from './predictionService';

interface OsrmRoute {
  distance: number; // meters
  duration: number; // seconds
  geometry: {
    type: 'LineString';
    coordinates: [number, number][]; // [lng, lat]
  };
  legs?: Array<{ summary?: string }>;
}

interface OsrmResponse {
  code: string;
  routes?: OsrmRoute[];
}

export class RouteService {
  private buildDemonstrationRoutes(input: {
    originName: string;
    originLat: number;
    originLng: number;
    destinationName: string;
    destinationLat: number;
    destinationLng: number;
  }): Array<{
    label: string;
    summary: string;
    distanceKm: number;
    baseDurationMin: number;
    geometry: Array<{ latitude: number; longitude: number }>;
  }> {
    const straightKm = Math.max(
      1.5,
      haversineKm(
        input.originLat,
        input.originLng,
        input.destinationLat,
        input.destinationLng
      )
    );
    const midLat = (input.originLat + input.destinationLat) / 2;
    const midLng = (input.originLng + input.destinationLng) / 2;
    const dLat = input.destinationLat - input.originLat;
    const dLng = input.destinationLng - input.originLng;

    // Perpendicular offset vectors to show distinct corridor shapes
    const norm = Math.sqrt(dLat * dLat + dLng * dLng) || 0.01;
    const perpLat = (-dLng / norm) * 0.018;
    const perpLng = (dLat / norm) * 0.018;

    return [
      {
        label: 'Demo Corridor A (Direct Arterial)',
        summary: `${input.originName} -> Central Arterial -> ${input.destinationName}`,
        distanceKm: Math.round(straightKm * 1.24 * 10) / 10,
        baseDurationMin: Math.round((straightKm * 1.24 / 38) * 60),
        geometry: [
          { latitude: input.originLat, longitude: input.originLng },
          { latitude: midLat + perpLat * 0.25, longitude: midLng + perpLng * 0.25 },
          { latitude: input.destinationLat, longitude: input.destinationLng },
        ],
      },
      {
        label: 'Demo Corridor B (Ring Road Bypass)',
        summary: `${input.originName} -> Ring Road / Expressway Loop -> ${input.destinationName}`,
        distanceKm: Math.round(straightKm * 1.42 * 10) / 10,
        baseDurationMin: Math.round((straightKm * 1.42 / 48) * 60),
        geometry: [
          { latitude: input.originLat, longitude: input.originLng },
          {
            latitude: input.originLat + dLat * 0.33 + perpLat,
            longitude: input.originLng + dLng * 0.33 + perpLng,
          },
          {
            latitude: input.originLat + dLat * 0.68 + perpLat * 0.85,
            longitude: input.originLng + dLng * 0.68 + perpLng * 0.85,
          },
          { latitude: input.destinationLat, longitude: input.destinationLng },
        ],
      },
      {
        label: 'Demo Corridor C (Alternate Link)',
        summary: `${input.originName} -> Southern/Eastern Link -> ${input.destinationName}`,
        distanceKm: Math.round(straightKm * 1.32 * 10) / 10,
        baseDurationMin: Math.round((straightKm * 1.32 / 41) * 60),
        geometry: [
          { latitude: input.originLat, longitude: input.originLng },
          { latitude: midLat - perpLat, longitude: midLng - perpLng },
          { latitude: input.destinationLat, longitude: input.destinationLng },
        ],
      },
    ];
  }

  async compareRoutes(input: {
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
    const departureTime = input.departureTime || new Date().toISOString();
    let rawRoutes: Array<{
      label: string;
      summary: string;
      distanceKm: number;
      baseDurationMin: number;
      geometry: Array<{ latitude: number; longitude: number }>;
    }> = [];
    let routingSource: 'osrm_openstreetmap' | 'demonstration_fallback' =
      'demonstration_fallback';

    try {
      const url = `${env.osrmBaseUrl}/route/v1/driving/${input.originLng},${input.originLat};${input.destinationLng},${input.destinationLat}?alternatives=true&overview=full&geometries=geojson&steps=false`;
      const response = await fetch(url, { signal: AbortSignal.timeout(4500) });
      if (response.ok) {
        const data = (await response.json()) as OsrmResponse;
        if (data.code === 'Ok' && data.routes && data.routes.length > 0) {
          routingSource = 'osrm_openstreetmap';
          rawRoutes = data.routes.slice(0, 3).map((r, idx) => {
            const coords = r.geometry.coordinates;
            // Downsample dense polylines to <= 80 points for smooth mobile rendering
            const step = Math.max(1, Math.floor(coords.length / 80));
            const sampled = coords
              .filter((_, i) => i % step === 0 || i === coords.length - 1)
              .map(([lng, lat]) => ({ latitude: lat, longitude: lng }));

            return {
              label: `OSRM Route ${idx + 1}`,
              summary:
                r.legs?.[0]?.summary ||
                `${input.originName} to ${input.destinationName}`,
              distanceKm: Math.round((r.distance / 1000) * 10) / 10,
              baseDurationMin: Math.round((r.duration / 60) * 10) / 10,
              geometry: sampled,
            };
          });
        }
      }
    } catch {
      // Network or OSRM unavailable; fall back to clearly labeled demo routes
    }

    if (rawRoutes.length === 0) {
      routingSource = 'demonstration_fallback';
      rawRoutes = this.buildDemonstrationRoutes(input);
    }

    const evaluated: RouteAlternative[] = await Promise.all(
      rawRoutes.map(async (route, index) => {
        const midPoint =
          route.geometry[Math.floor(route.geometry.length / 2)] || {
            latitude: (input.originLat + input.destinationLat) / 2,
            longitude: (input.originLng + input.destinationLng) / 2,
          };

        // Query XGBoost using the route's midpoint and true route distance
        const mlRes = await predictionService.runRawInference({
          origin_lat: input.originLat,
          origin_lng: input.originLng,
          destination_lat: midPoint.latitude,
          destination_lng: midPoint.longitude,
          departure_time: departureTime,
          route_distance_km: route.distanceKm,
          horizons: [0],
          // Give ring road / longer expressway alternatives realistic speed limit hint
          road_type: index === 1 ? 'expressway' : 'arterial',
          speed_limit_kmh: index === 1 ? 75 : 55,
        });

        const primary = mlRes.primary_prediction;
        const score = primary.predicted_congestion_score;
        const speed = primary.predicted_speed_kmh;
        const estDuration = Math.max(
          route.baseDurationMin,
          Math.round(((route.distanceKm / Math.max(speed, 8)) * 60) * 10) / 10
        );
        const delay = Math.max(
          0,
          Math.round((estDuration - route.baseDurationMin) * 10) / 10
        );

        return {
          routeId: `route-${index + 1}`,
          label: route.label,
          summary: route.summary,
          distanceKm: route.distanceKm,
          baseDurationMin: route.baseDurationMin,
          estimatedDurationMin: estDuration,
          expectedDelayMin: delay,
          predictedCongestionScore: score,
          predictedCategory: scoreToCategory(score),
          predictedSpeedKmh: speed,
          confidenceScore: primary.confidence_score,
          routingSource,
          isDemonstrationRoute: routingSource === 'demonstration_fallback',
          isSimulatedTraffic: mlRes.is_simulated,
          geometry: route.geometry,
          tags: [],
        };
      })
    );

    // Tag best routes across criteria
    const fastest = [...evaluated].sort(
      (a, b) => a.estimatedDurationMin - b.estimatedDurationMin
    )[0];
    const lowestCong = [...evaluated].sort(
      (a, b) => a.predictedCongestionScore - b.predictedCongestionScore
    )[0];
    const shortest = [...evaluated].sort((a, b) => a.distanceKm - b.distanceKm)[0];

    for (const r of evaluated) {
      if (r.routeId === fastest?.routeId) r.tags.push('Fastest ETA');
      if (r.routeId === lowestCong?.routeId) r.tags.push('Lowest Congestion');
      if (r.routeId === shortest?.routeId) r.tags.push('Shortest Distance');
    }

    evaluated.sort((a, b) => {
      if (input.preference === 'lowest_congestion') {
        return a.predictedCongestionScore - b.predictedCongestionScore;
      }
      if (input.preference === 'shortest') {
        return a.distanceKm - b.distanceKm;
      }
      return a.estimatedDurationMin - b.estimatedDurationMin;
    });

    return {
      routes: evaluated,
      routingSource,
      isDemonstrationRoute: routingSource === 'demonstration_fallback',
      attribution:
        routingSource === 'osrm_openstreetmap'
          ? 'Route geometry & distances via OSRM / © OpenStreetMap contributors. Congestion overlay via GridLock XGBoost.'
          : 'Demonstration route corridors (OSRM unreachable). Distances/shapes are illustrative approximations.',
      departureTime,
    };
  }
}

export const routeService = new RouteService();
