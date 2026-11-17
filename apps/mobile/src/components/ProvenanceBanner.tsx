import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../constants/theme';

interface Props {
  type: 'simulated' | 'osrm' | 'demo_route' | 'info';
  text: string;
}

export function ProvenanceBanner({ type, text }: Props) {
  const isWarning = type === 'simulated' || type === 'demo_route';
  const color = isWarning ? COLORS.moderate : COLORS.primary;
  const bg = isWarning ? COLORS.warningBg : COLORS.infoBg;
  const iconName = isWarning ? 'flask-outline' : 'navigate-circle-outline';

  return (
    <View style={[styles.container, { backgroundColor: bg, borderColor: color }]}>
      <Ionicons name={iconName} size={16} color={color} style={styles.icon} />
      <Text style={[styles.text, { color: COLORS.text }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    gap: 8,
  },
  icon: {
    marginTop: 1,
  },
  text: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
  },
});
