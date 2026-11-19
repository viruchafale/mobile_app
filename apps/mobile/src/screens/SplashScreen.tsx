import { Ionicons } from '@expo/vector-icons';
import React, { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../constants/theme';
import { api } from '../services/api';

interface Props {
  onReady: () => void;
}

export function SplashScreen({ onReady }: Props) {
  useEffect(() => {
    let mounted = true;
    async function bootstrap() {
      await api.init();
      await api.getHealth().catch(() => undefined);
      setTimeout(() => {
        if (mounted) onReady();
      }, 950);
    }
    bootstrap();
    return () => {
      mounted = false;
    };
  }, [onReady]);

  return (
    <View style={styles.container}>
      <View style={styles.logoRing}>
        <Ionicons name="pulse" size={44} color={COLORS.primary} />
      </View>
      <Text style={styles.brand}>GRIDLOCK</Text>
      <Text style={styles.subtitle}>Spatio-Temporal Traffic Mobility Predictor</Text>
      <View style={styles.regionPill}>
        <Ionicons name="location" size={14} color={COLORS.primary} />
        <Text style={styles.regionText}>Delhi NCR · India</Text>
      </View>
      <ActivityIndicator size="small" color={COLORS.primary} style={styles.loader} />
      <Text style={styles.footer}>Initializing XGBoost inference & corridor map…</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  logoRing: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: COLORS.primaryDim,
    borderWidth: 2,
    borderColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  brand: {
    fontSize: 32,
    fontWeight: '800',
    color: COLORS.text,
    letterSpacing: 4,
  },
  subtitle: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 8,
    textAlign: 'center',
  },
  regionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 18,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  regionText: {
    color: COLORS.text,
    fontSize: 12,
    fontWeight: '600',
  },
  loader: {
    marginTop: 32,
  },
  footer: {
    marginTop: 10,
    fontSize: 12,
    color: COLORS.textMuted,
  },
});
