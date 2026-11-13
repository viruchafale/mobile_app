export interface DelhiCorridorPreset {
  code: string;
  name: string;
  zone: string;
  latitude: number;
  longitude: number;
}

export const DELHI_LOCATIONS: DelhiCorridorPreset[] = [
  { code: 'DEL-CP-01', name: 'Connaught Place', zone: 'Central Delhi', latitude: 28.6315, longitude: 77.2167 },
  { code: 'DEL-ITO-02', name: 'ITO Crossing', zone: 'Central Delhi', latitude: 28.6289, longitude: 77.2414 },
  { code: 'DEL-DK-03', name: 'Dhaula Kuan', zone: 'South West Delhi', latitude: 28.5919, longitude: 77.1617 },
  { code: 'DEL-AIIMS-04', name: 'AIIMS Flyover', zone: 'South Delhi', latitude: 28.5672, longitude: 77.2100 },
  { code: 'DEL-ASH-05', name: 'Ashram Chowk', zone: 'South East Delhi', latitude: 28.5718, longitude: 77.2591 },
  { code: 'DEL-KG-06', name: 'Kashmere Gate ISBT', zone: 'North Delhi', latitude: 28.6675, longitude: 77.2282 },
  { code: 'DEL-AV-07', name: 'Anand Vihar ISBT', zone: 'East Delhi', latitude: 28.6469, longitude: 77.3160 },
  { code: 'GGN-CC-08', name: 'Cyber City Gurugram', zone: 'Gurugram', latitude: 28.4950, longitude: 77.0895 },
  { code: 'GGN-RC-09', name: 'Rajiv Chowk Gurugram', zone: 'Gurugram', latitude: 28.4472, longitude: 77.0326 },
  { code: 'NOI-DND-10', name: 'DND Flyway Plaza', zone: 'Noida', latitude: 28.5735, longitude: 77.3025 },
  { code: 'NOI-S18-11', name: 'Noida Sector 18', zone: 'Noida', latitude: 28.5708, longitude: 77.3261 },
  { code: 'DEL-MAH-13', name: 'IGI Airport (Mahipalpur)', zone: 'South West Delhi', latitude: 28.5476, longitude: 77.1190 },
  { code: 'DEL-DWK-17', name: 'Dwarka Mor', zone: 'West Delhi', latitude: 28.6193, longitude: 77.0332 },
  { code: 'FBD-BAD-19', name: 'Badarpur Border', zone: 'Faridabad', latitude: 28.4931, longitude: 77.3029 },
];

export const INCIDENT_CATEGORIES = [
  { key: 'accident', label: 'Accident', icon: 'alert-octagon' },
  { key: 'road_closure', label: 'Road Closure', icon: 'block-helper' },
  { key: 'construction', label: 'Construction', icon: 'cone' },
  { key: 'waterlogging', label: 'Waterlogging', icon: 'water' },
  { key: 'vehicle_breakdown', label: 'Breakdown', icon: 'tow-truck' },
  { key: 'heavy_congestion', label: 'Heavy Jam', icon: 'traffic-light' },
  { key: 'other_obstruction', label: 'Obstruction', icon: 'alert-circle' },
] as const;
