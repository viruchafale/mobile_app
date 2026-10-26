export type CongestionCategory = 'low' | 'moderate' | 'heavy' | 'severe';

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371.0;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(Math.min(1, Math.max(0, a))));
}

export function scoreToCategory(score: number): CongestionCategory {
  if (score < 30) return 'low';
  if (score < 55) return 'moderate';
  if (score < 78) return 'heavy';
  return 'severe';
}
