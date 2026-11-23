import { Ionicons } from '@expo/vector-icons';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import MapView, { Marker, Polyline, UrlTile } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CongestionBadge } from '../components/CongestionBadge';
import { ProvenanceBanner } from '../components/ProvenanceBanner';
import { DELHI_LOCATIONS } from '../constants/corridors';
import { COLORS, CONGESTION_META, DARK_MAP_STYLE } from '../constants/theme';
import { RootStackParamList } from '../navigation/types';
import { api } from '../services/api';
import { RouteAlternative } from '../types';

type Props = NativeStackScreenProps<RootStackParamList, 'RouteCompare'>;

export function RouteCompareScreen({ route, navigation }: Props) {
  const params = route.params || {
    originName: DELHI_LOCATIONS[0].name,
    originLat: DELHI_LOCATIONS[0].latitude,
    originLng: DELHI_LOCATIONS[0].longitude,
    destinationName: DELHI_LOCATIONS[7].name,
    destinationLat: DELHI_LOCATIONS[7].latitude,
    destinationLng: DELHI_LOCATIONS[7].longitude,
  };

  const [preference, setPreference] = useState<
    'fastest' | 'lowest_congestion' | 'shortest'
  >('fastest');
  const [routes, setRoutes] = useState<RouteAlternative[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [attribution, setAttribution] = useState('');
  const [isDemoRoute, setIsDemoRoute] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadRoutes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.compareRoutes({
        originName: params.originName,
        originLat: params.originLat,
        originLng: params.originLng,
        destinationName: params.destinationName,
        destinationLat: params.destinationLat,
        destinationLng: params.destinationLng,
        departureTime: params.departureTime,
        preference,
      });
      setRoutes(res.routes);
      setSelectedId(res.routes[0]?.routeId || null);
      setAttribution(res.attribution);
      setIsDemoRoute(res.isDemonstrationRoute);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to compare routes.');
    } finally {
      setLoading(false);
    }
  }, [
    params.originName,
    params.originLat,
    params.originLng,
    params.destinationName,
    params.destinationLat,
    params.destinationLng,
    params.departureTime,
    preference,
  ]);

  useEffect(() => {
    loadRoutes();
  }, [loadRoutes]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={20} color={COLORS.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Smart Route Comparison</Text>
          <Text style={styles.subtitle} numberOfLines={1}>
            {params.originName} → {params.destinationName}
          </Text>
        </View>
      </View>

      <View style={styles.prefRow}>
        {(
          [
            { key: 'fastest', label: 'Fastest ETA' },
            { key: 'lowest_congestion', label: 'Low Congestion' },
            { key: 'shortest', label: 'Shortest Dist' },
          ] as const
        ).map((item) => {
          const active = preference === item.key;
          return (
            <TouchableOpacity
              key={item.key}
              style={[styles.prefTab, active && styles.prefTabActive]}
              onPress={() => setPreference(item.key)}
            >
              <Text style={[styles.prefText, active && styles.prefTextActive]}>
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={styles.mapBox}>
        <MapView
          style={styles.map}
          customMapStyle={DARK_MAP_STYLE}
          initialRegion={{
            latitude: (params.originLat + params.destinationLat) / 2,
            longitude: (params.originLng + params.destinationLng) / 2,
            latitudeDelta:
              Math.max(0.08, Math.abs(params.originLat - params.destinationLat) * 1.8),
            longitudeDelta:
              Math.max(0.08, Math.abs(params.originLng - params.destinationLng) * 1.8),
          }}
        >
          <UrlTile
            urlTemplate="https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png"
            maximumZ={19}
            flipY={false}
          />
          <Marker
            coordinate={{ latitude: params.originLat, longitude: params.originLng }}
            pinColor={COLORS.low}
            title={params.originName}
          />
          <Marker
            coordinate={{
              latitude: params.destinationLat,
              longitude: params.destinationLng,
            }}
            pinColor={COLORS.severe}
            title={params.destinationName}
          />
          {routes.map((r) => {
            const isSelected = r.routeId === selectedId;
            const color = CONGESTION_META[r.predictedCategory].color;
            return (
              <Polyline
                key={r.routeId}
                coordinates={r.geometry}
                strokeColor={isSelected ? COLORS.primary : color}
                strokeWidth={isSelected ? 5 : 3}
                lineDashPattern={r.isDemonstrationRoute ? [6, 4] : undefined}
              />
            );
          })}
        </MapView>
      </View>

      <ScrollView contentContainerStyle={styles.listContent}>
        {attribution.length > 0 && (
          <ProvenanceBanner
            type={isDemoRoute ? 'demo_route' : 'osrm'}
            text={attribution}
          />
        )}

        {loading && (
          <View style={styles.centerBox}>
            <ActivityIndicator size="small" color={COLORS.primary} />
            <Text style={styles.loadingText}>Evaluating route alternatives with XGBoost…</Text>
          </View>
        )}

        {error && !loading && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity onPress={loadRoutes} style={styles.retryBtn}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}

        {!loading &&
          routes.map((r) => {
            const isSelected = r.routeId === selectedId;
            return (
              <TouchableOpacity
                key={r.routeId}
                style={[styles.routeCard, isSelected && styles.routeCardSelected]}
                onPress={() => setSelectedId(r.routeId)}
              >
                <View style={styles.cardTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.routeLabel}>{r.label}</Text>
                    <Text style={styles.routeSummary}>{r.summary}</Text>
                  </View>
                  <CongestionBadge
                    category={r.predictedCategory}
                    score={r.predictedCongestionScore}
                  />
                </View>

                <View style={styles.statsRow}>
                  <View style={styles.statItem}>
                    <Text style={styles.statVal}>{r.estimatedDurationMin} min</Text>
                    <Text style={styles.statKey}>Est. Time</Text>
                  </View>
                  <View style={styles.statItem}>
                    <Text style={styles.statVal}>{r.distanceKm} km</Text>
                    <Text style={styles.statKey}>Distance</Text>
                  </View>
                  <View style={styles.statItem}>
                    <Text style={styles.statVal}>+{r.expectedDelayMin} min</Text>
                    <Text style={styles.statKey}>Delay</Text>
                  </View>
                  <View style={styles.statItem}>
                    <Text style={styles.statVal}>{r.predictedSpeedKmh} km/h</Text>
                    <Text style={styles.statKey}>Pred. Speed</Text>
                  </View>
                </View>

                {r.tags.length > 0 && (
                  <View style={styles.tagsRow}>
                    {r.tags.map((tag) => (
                      <View key={tag} style={styles.tagPill}>
                        <Text style={styles.tagText}>{tag}</Text>
                      </View>
                    ))}
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    gap: 10,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: COLORS.text, fontSize: 17, fontWeight: '800' },
  subtitle: { color: COLORS.textSecondary, fontSize: 12 },
  prefRow: {
    flexDirection: 'row',
    padding: 10,
    gap: 8,
    backgroundColor: COLORS.surface,
  },
  prefTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  prefTabActive: {
    backgroundColor: COLORS.primaryDim,
    borderColor: COLORS.primary,
  },
  prefText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  prefTextActive: { color: COLORS.primary, fontWeight: '700' },
  mapBox: { height: 210, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  map: { flex: 1 },
  listContent: { padding: 12, gap: 10, paddingBottom: 28 },
  centerBox: { padding: 24, alignItems: 'center', gap: 8 },
  loadingText: { color: COLORS.textSecondary, fontSize: 12 },
  errorBox: {
    backgroundColor: COLORS.severeBg,
    borderColor: COLORS.severe,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  errorText: { color: COLORS.text, fontSize: 12, flex: 1 },
  retryBtn: {
    backgroundColor: COLORS.severe,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  retryText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  routeCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  routeCardSelected: { borderColor: COLORS.primary, backgroundColor: COLORS.card },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  routeLabel: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  routeSummary: { color: COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: COLORS.bg,
    borderRadius: 10,
    padding: 10,
  },
  statItem: { alignItems: 'center' },
  statVal: { color: COLORS.text, fontSize: 13, fontWeight: '700' },
  statKey: { color: COLORS.textMuted, fontSize: 10, marginTop: 2 },
  tagsRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  tagPill: {
    backgroundColor: COLORS.primaryDim,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  tagText: { color: COLORS.primary, fontSize: 11, fontWeight: '700' },
});
