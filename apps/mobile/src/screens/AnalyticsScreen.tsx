import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ProvenanceBanner } from '../components/ProvenanceBanner';
import { SimpleBarChart } from '../components/SimpleBarChart';
import { COLORS } from '../constants/theme';
import { api } from '../services/api';
import {
  AnalyticsOverviewResponse,
  CongestionTrendsResponse,
  HotspotItem,
} from '../types';

const CHART_WIDTH = Math.min(360, Dimensions.get('window').width - 60);

export function AnalyticsScreen() {
  const [overview, setOverview] = useState<AnalyticsOverviewResponse | null>(null);
  const [trends, setTrends] = useState<CongestionTrendsResponse | null>(null);
  const [hotspots, setHotspots] = useState<HotspotItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setError(null);
    try {
      const [ov, tr, hs] = await Promise.all([
        api.getAnalyticsOverview(),
        api.getAnalyticsCongestion(),
        api.getAnalyticsHotspots(6),
      ]);
      setOverview(ov);
      setTrends(tr);
      setHotspots(hs.hotspots);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load analytics.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Traffic Analytics</Text>
          <Text style={styles.subtitle}>Delhi NCR congestion patterns & model metrics</Text>
        </View>
        <TouchableOpacity style={styles.refreshBtn} onPress={loadAnalytics}>
          <Ionicons name="refresh" size={18} color={COLORS.text} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadAnalytics();
            }}
            tintColor={COLORS.primary}
          />
        }
      >
        {loading && (
          <View style={styles.centerBox}>
            <ActivityIndicator size="small" color={COLORS.primary} />
            <Text style={styles.loadingText}>Aggregating corridor analytics…</Text>
          </View>
        )}

        {error && !loading && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {overview && (
          <>
            <ProvenanceBanner
              type={overview.dataProvenance.hasRealSensorFeed ? 'info' : 'simulated'}
              text={`${overview.dataProvenance.notice} (${overview.dataProvenance.simulatedRecords} synthetic vs ${overview.dataProvenance.observedRecords} observed sensor records)`}
            />

            <View style={styles.kpiGrid}>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiVal}>
                  {overview.overview.averageNetworkCongestion}
                </Text>
                <Text style={styles.kpiLabel}>Avg Congestion /100</Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiVal}>
                  {overview.overview.averageNetworkSpeedKmh} km/h
                </Text>
                <Text style={styles.kpiLabel}>Avg Corridor Speed</Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiVal}>{overview.overview.activeIncidents}</Text>
                <Text style={styles.kpiLabel}>Active Incidents</Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiVal}>
                  {overview.overview.totalPredictionsLogged}
                </Text>
                <Text style={styles.kpiLabel}>Forecasts Logged</Text>
              </View>
            </View>
          </>
        )}

        {trends && (
          <>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Congestion by Hour of Day (00–23h)</Text>
              <Text style={styles.cardSub}>
                Sample / synthetic baseline curve highlighting morning & evening peaks
              </Text>
              <SimpleBarChart
                width={CHART_WIDTH}
                data={trends.byHour.map((h) => ({
                  label: `${h.hour}`,
                  value: h.avgCongestionScore,
                }))}
                showEveryNthLabel={3}
              />
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>Congestion by Weekday</Text>
              <Text style={styles.cardSub}>Average congestion score across days of week</Text>
              <SimpleBarChart
                width={CHART_WIDTH}
                height={130}
                data={trends.byWeekday.map((d) => ({
                  label: d.dayName,
                  value: d.avgCongestionScore,
                }))}
              />
            </View>
          </>
        )}

        {hotspots.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Most Congested Corridors</Text>
            <Text style={styles.cardSub}>Ranked by historical/synthetic baseline score</Text>
            {hotspots.map((h, idx) => (
              <View key={h.segmentId} style={styles.hotspotRow}>
                <Text style={styles.rank}>#{idx + 1}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.hotspotName}>{h.name}</Text>
                  <Text style={styles.hotspotSub}>
                    {h.cityZone} · Avg {h.avgSpeedKmh} km/h · Peak {h.peakCongestionScore}
                  </Text>
                </View>
                <View style={styles.scorePill}>
                  <Text style={styles.scorePillText}>{h.avgCongestionScore}</Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {overview && overview.incidentStats.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Incident Breakdown</Text>
            <Text style={styles.cardSub}>
              Sample ({overview.overview.sampleIncidents}) + Community (
              {overview.overview.userIncidents}) reports
            </Text>
            {overview.incidentStats.map((stat) => (
              <View key={stat.category} style={styles.statRow}>
                <Text style={styles.statName}>
                  {stat.category.replace(/_/g, ' ').toUpperCase()}
                </Text>
                <Text style={styles.statCount}>{stat.count}</Text>
              </View>
            ))}
          </View>
        )}

        {overview?.modelMetadata && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>XGBoost Model Evaluation (Held-Out Test)</Text>
            <Text style={styles.cardSub}>
              {overview.modelMetadata.split_strategy} ·{' '}
              {overview.modelMetadata.dataset_rows_total.toLocaleString()} rows
            </Text>
            <View style={styles.metricsGrid}>
              <View style={styles.metricBox}>
                <Text style={styles.metricVal}>
                  {overview.modelMetadata.evaluation_metrics.congestion_score_regression.mae}
                </Text>
                <Text style={styles.metricKey}>Score MAE</Text>
              </View>
              <View style={styles.metricBox}>
                <Text style={styles.metricVal}>
                  {overview.modelMetadata.evaluation_metrics.congestion_score_regression.r2}
                </Text>
                <Text style={styles.metricKey}>Score R²</Text>
              </View>
              <View style={styles.metricBox}>
                <Text style={styles.metricVal}>
                  {Math.round(
                    overview.modelMetadata.evaluation_metrics.category_classification
                      .accuracy * 100
                  )}
                  %
                </Text>
                <Text style={styles.metricKey}>Class Accuracy</Text>
              </View>
              <View style={styles.metricBox}>
                <Text style={styles.metricVal}>
                  {overview.modelMetadata.evaluation_metrics.category_classification.f1_weighted}
                </Text>
                <Text style={styles.metricKey}>Weighted F1</Text>
              </View>
            </View>
            {overview.modelMetadata.note && (
              <Text style={styles.modelNote}>{overview.modelMetadata.note}</Text>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  title: { color: COLORS.text, fontSize: 20, fontWeight: '800' },
  subtitle: { color: COLORS.textSecondary, fontSize: 12 },
  refreshBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { padding: 14, gap: 12, paddingBottom: 32 },
  centerBox: { padding: 24, alignItems: 'center', gap: 8 },
  loadingText: { color: COLORS.textSecondary, fontSize: 12 },
  errorBox: {
    backgroundColor: COLORS.severeBg,
    borderColor: COLORS.severe,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  errorText: { color: COLORS.text, fontSize: 12 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48%',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  kpiVal: { color: COLORS.primary, fontSize: 22, fontWeight: '800' },
  kpiLabel: { color: COLORS.textSecondary, fontSize: 11, marginTop: 2 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  cardTitle: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  cardSub: { color: COLORS.textMuted, fontSize: 11, marginBottom: 4 },
  hotspotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 7,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  rank: { color: COLORS.primary, fontWeight: '800', width: 24, fontSize: 13 },
  hotspotName: { color: COLORS.text, fontSize: 13, fontWeight: '600' },
  hotspotSub: { color: COLORS.textSecondary, fontSize: 11, marginTop: 1 },
  scorePill: {
    backgroundColor: COLORS.heavyBg,
    borderColor: COLORS.heavy,
    borderWidth: 1,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  scorePillText: { color: COLORS.heavy, fontWeight: '800', fontSize: 12 },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  statName: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  statCount: { color: COLORS.text, fontSize: 13, fontWeight: '800' },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metricBox: {
    width: '48%',
    backgroundColor: COLORS.card,
    borderRadius: 10,
    padding: 10,
  },
  metricVal: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  metricKey: { color: COLORS.textMuted, fontSize: 11, marginTop: 2 },
  modelNote: { color: COLORS.textMuted, fontSize: 11, lineHeight: 16, marginTop: 4 },
});
