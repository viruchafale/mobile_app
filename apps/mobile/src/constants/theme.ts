import { CongestionCategory } from '../types';

export const COLORS = {
  bg: '#080D17',
  surface: '#101827',
  card: '#162033',
  cardElevated: '#1C2940',
  border: '#24344F',
  text: '#F1F5F9',
  textSecondary: '#94A3B8',
  textMuted: '#64748B',
  primary: '#00D4FF',
  primaryDim: 'rgba(0, 212, 255, 0.14)',
  accentPurple: '#818CF8',

  low: '#22C55E',
  lowBg: 'rgba(34, 197, 94, 0.16)',
  moderate: '#F59E0B',
  moderateBg: 'rgba(245, 158, 11, 0.16)',
  heavy: '#F97316',
  heavyBg: 'rgba(249, 115, 22, 0.16)',
  severe: '#EF4444',
  severeBg: 'rgba(239, 68, 68, 0.16)',

  infoBg: 'rgba(56, 189, 248, 0.12)',
  warningBg: 'rgba(245, 158, 11, 0.14)',
};

export const CONGESTION_META: Record<
  CongestionCategory,
  { label: string; color: string; bg: string; range: string }
> = {
  low: { label: 'Low', color: COLORS.low, bg: COLORS.lowBg, range: '0–29' },
  moderate: {
    label: 'Moderate',
    color: COLORS.moderate,
    bg: COLORS.moderateBg,
    range: '30–54',
  },
  heavy: { label: 'Heavy', color: COLORS.heavy, bg: COLORS.heavyBg, range: '55–77' },
  severe: {
    label: 'Severe',
    color: COLORS.severe,
    bg: COLORS.severeBg,
    range: '78–100',
  },
};

export const DARK_MAP_STYLE = [
  { elementType: 'geometry', stylers: [{ color: '#0f172a' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#94a3b8' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0b1120' }] },
  {
    featureType: 'road',
    elementType: 'geometry',
    stylers: [{ color: '#1e293b' }],
  },
  {
    featureType: 'road.highway',
    elementType: 'geometry',
    stylers: [{ color: '#334155' }],
  },
  {
    featureType: 'water',
    elementType: 'geometry',
    stylers: [{ color: '#082f49' }],
  },
  {
    featureType: 'poi',
    elementType: 'labels',
    stylers: [{ visibility: 'off' }],
  },
];
