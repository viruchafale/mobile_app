import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CongestionBadge } from '../components/CongestionBadge';
import { PRESET_API_URLS } from '../constants/config';
import { COLORS } from '../constants/theme';
import { api } from '../services/api';
import { HealthResponse, TrafficPredictionRecord } from '../types';

export function SettingsScreen() {
  const [apiUrl, setApiUrl] = useState(api.getBaseUrl());
  const [testing, setTesting] = useState(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [connError, setConnError] = useState<string | null>(null);
  const [history, setHistory] = useState<TrafficPredictionRecord[]>([]);

  const loadHistory = useCallback(async () => {
    const items = await api.getLocalPredictionHistory();
    setHistory(items);
  }, []);

  const testConnection = useCallback(async (urlToTest?: string) => {
    setTesting(true);
    setConnError(null);
    try {
      const target = await api.updateBaseUrl(urlToTest || apiUrl);
      setApiUrl(target);
      const res = await api.getHealth();
      setHealth(res);
    } catch (err) {
      setHealth(null);
      setConnError(
        err instanceof Error ? err.message : 'Unable to reach backend server.'
      );
    } finally {
      setTesting(false);
    }
  }, [apiUrl]);

  useEffect(() => {
    loadHistory();
    testConnection(api.getBaseUrl());
  }, [loadHistory, testConnection]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.title}>Profile & Settings</Text>
        <Text style={styles.subtitle}>Backend networking, history & data transparency</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Backend API Configuration</Text>
          <Text style={styles.cardSub}>
            Android physical devices must use your Mac LAN IP; Android emulators use 10.0.2.2.
          </Text>

          <TextInput
            style={styles.input}
            value={apiUrl}
            onChangeText={setApiUrl}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="http://10.7.9.120:4000"
            placeholderTextColor={COLORS.textMuted}
          />

          <View style={styles.presetRow}>
            <TouchableOpacity
              style={styles.presetBtn}
              onPress={() => testConnection(PRESET_API_URLS.physicalAndroid)}
            >
              <Text style={styles.presetText}>Mac LAN IP</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.presetBtn}
              onPress={() => testConnection(PRESET_API_URLS.androidEmulator)}
            >
              <Text style={styles.presetText}>Android Emulator</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.presetBtn}
              onPress={() => testConnection(PRESET_API_URLS.localhost)}
            >
              <Text style={styles.presetText}>Localhost</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.testBtn}
            onPress={() => testConnection()}
            disabled={testing}
          >
            {testing ? (
              <ActivityIndicator size="small" color={COLORS.bg} />
            ) : (
              <>
                <Ionicons name="pulse" size={16} color={COLORS.bg} />
                <Text style={styles.testBtnText}>Save & Test Connection</Text>
              </>
            )}
          </TouchableOpacity>

          {health && (
            <View style={styles.statusOk}>
              <Text style={styles.statusTitle}>Connected · {health.service}</Text>
              <Text style={styles.statusDetail}>DB: {health.database.details}</Text>
              {health.mlModel && (
                <Text style={styles.statusDetail}>
                  ML: {health.mlModel.name} v{health.mlModel.version} (
                  {health.mlModel.isSyntheticTraining ? 'Synthetic training' : 'Historical data'})
                </Text>
              )}
            </View>
          )}

          {connError && (
            <View style={styles.statusErr}>
              <Text style={styles.statusErrText}>{connError}</Text>
            </View>
          )}
        </View>

        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>Recent Predictions</Text>
            {history.length > 0 && (
              <TouchableOpacity
                onPress={async () => {
                  await api.clearLocalPredictionHistory();
                  setHistory([]);
                }}
              >
                <Text style={styles.clearText}>Clear</Text>
              </TouchableOpacity>
            )}
          </View>

          {history.length === 0 ? (
            <Text style={styles.emptyHistory}>
              No forecasts saved yet. Run a prediction in the Predict tab.
            </Text>
          ) : (
            history.slice(0, 5).map((item) => (
              <View key={item.id} style={styles.historyRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.historyRoute}>
                    {item.originName} → {item.destinationName}
                  </Text>
                  <Text style={styles.historyMeta}>
                    {item.estimatedDurationMin} min (+{item.expectedDelayMin}m delay) ·{' '}
                    {new Date(item.departureTime).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </Text>
                </View>
                <CongestionBadge
                  category={item.predictedCategory}
                  score={item.predictedCongestionScore}
                  compact
                />
              </View>
            ))
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>About GridLock & Data Integrity</Text>
          <Text style={styles.aboutText}>
            GridLock is a Delhi NCR spatio-temporal traffic predictor built with React Native
            Expo, Node.js/Express, PostgreSQL/PostGIS, OpenStreetMap/OSRM routing, and XGBoost.
          </Text>
          <Text style={styles.aboutText}>
            Transparency guarantee: Simulated baseline traffic records, experimental model
            forecasts, community incident reports, and OSRM vs demonstration routes are always
            explicitly labeled.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  title: { color: COLORS.text, fontSize: 20, fontWeight: '800' },
  subtitle: { color: COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  content: { padding: 14, gap: 12, paddingBottom: 32 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  cardTitle: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  cardSub: { color: COLORS.textSecondary, fontSize: 12, lineHeight: 17 },
  input: {
    backgroundColor: COLORS.card,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    color: COLORS.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  presetRow: { flexDirection: 'row', gap: 8 },
  presetBtn: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  presetText: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '600' },
  testBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 11,
  },
  testBtnText: { color: COLORS.bg, fontWeight: '800', fontSize: 13 },
  statusOk: {
    backgroundColor: COLORS.lowBg,
    borderColor: COLORS.low,
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    gap: 3,
  },
  statusTitle: { color: COLORS.low, fontWeight: '700', fontSize: 13 },
  statusDetail: { color: COLORS.text, fontSize: 12 },
  statusErr: {
    backgroundColor: COLORS.severeBg,
    borderColor: COLORS.severe,
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
  },
  statusErrText: { color: COLORS.text, fontSize: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  clearText: { color: COLORS.primary, fontSize: 12, fontWeight: '700' },
  emptyHistory: { color: COLORS.textMuted, fontSize: 12 },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  historyRoute: { color: COLORS.text, fontSize: 13, fontWeight: '600' },
  historyMeta: { color: COLORS.textSecondary, fontSize: 11, marginTop: 2 },
  aboutText: { color: COLORS.textSecondary, fontSize: 12, lineHeight: 18 },
});
