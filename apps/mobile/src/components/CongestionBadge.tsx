import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CONGESTION_META } from '../constants/theme';
import { CongestionCategory } from '../types';

interface Props {
  category: CongestionCategory;
  score?: number;
  compact?: boolean;
}

export function CongestionBadge({ category, score, compact }: Props) {
  const meta = CONGESTION_META[category] || CONGESTION_META.moderate;
  return (
    <View style={[styles.badge, { backgroundColor: meta.bg, borderColor: meta.color }]}>
      <View style={[styles.dot, { backgroundColor: meta.color }]} />
      <Text style={[styles.label, { color: meta.color }]}>
        {meta.label}
        {!compact && score !== undefined ? ` · ${Math.round(score)}` : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 6,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});
