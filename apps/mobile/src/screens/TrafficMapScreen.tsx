import { Ionicons } from '@expo/vector-icons';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { CompositeNavigationProp, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import MapView, { Circle, Marker, UrlTile } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CongestionBadge } from '../components/CongestionBadge';
import { ProvenanceBanner } from '../components/ProvenanceBanner';
import { DELHI_NCR_REGION } from '../constants/config';
import { COLORS, CONGESTION_META, DARK_MAP_STYLE } from '../constants/theme';
import { useUserLocation } from '../hooks/useUserLocation';
import { MainTabParamList, RootStackParamList } from '../navigation/types';
import { api } from '../services/api';
import { CongestionCategory, IncidentRecord, RoadSegmentTraffic } from '../types';

type NavProp = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'Home'>,
  NativeStackNavigationProp<RootStackParamList>
>;

export function TrafficMapScreen() {
  const navigation = useNavigation<NavProp>();
  const mapRef = useRef<MapView | null>(null);
  const {
    latitude: userLat,
    longitude: userLng,
    permissionStatus,
    refreshLocation,
  } = useUserLocation();

  const [segments, setSegments] = useState<RoadSegmentTraffic[]>([]);
  const [incidents, setIncidents] = useState<IncidentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CongestionCategory | 'all'>('all');
  const [selectedSegment, setSelectedSegment] = useState<RoadSegmentTraffic | null>(null);
  const [selectedIncident, setSelectedIncident] = useState<IncidentRecord | null>(null);
  const [legendVisible, setLegendVisible] = useState(false);

  const loadMapData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [trafficRes, incRes] = await Promise.all([
        api.getTraffic(),
        api.listIncidents(),
      ]);
      setSegments(trafficRes.items);
      setIncidents(incRes.items.filter((i) => i.status !== 'resolved'));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to reach GridLock backend. Check Profile > Server URL.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMapData();
  }, [loadMapData]);

  const filteredSegments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return segments.filter((seg) => {
      const matchesCat =
        selectedCategory === 'all' || seg.congestionCategory === selectedCategory;
      const matchesQ =
        !q ||
        seg.name.toLowerCase().includes(q) ||
        seg.corridor.toLowerCase().includes(q) ||
        seg.cityZone.toLowerCase().includes(q);
      return matchesCat && matchesQ;
    });
  }, [segments, searchQuery, selectedCategory]);

  const centerOnUser = async () => {
    await refreshLocation();
    if (userLat !== null && userLng !== null) {
      mapRef.current?.animateToRegion(
        {
          latitude: userLat,
          longitude: userLng,
          latitudeDelta: 0.08,
          longitudeDelta: 0.08,
        },
        500
      );
    }
  };

  const focusSegment = (seg: RoadSegmentTraffic) => {
    setSelectedIncident(null);
    setSelectedSegment(seg);
    mapRef.current?.animateToRegion(
      {
        latitude: seg.latitude,
        longitude: seg.longitude,
        latitudeDelta: 0.06,
        longitudeDelta: 0.06,
      },
      450
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topPanel}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.headerTitle}>Delhi NCR Traffic Map</Text>
            <Text style={styles.headerSub}>
              {segments.length} corridors · {incidents.length} active incidents
            </Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.iconBtn} onPress={() => setLegendVisible(true)}>
              <Ionicons name="information-circle-outline" size={20} color={COLORS.primary} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconBtn} onPress={loadMapData}>
              <Ionicons name="refresh" size={19} color={COLORS.text} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.searchBar}>
          <Ionicons name="search" size={17} color={COLORS.textSecondary} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search CP, ITO, NH-48, Noida, Cyber City..."
            placeholderTextColor={COLORS.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={17} color={COLORS.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipsScroll}>
          {(['all', 'low', 'moderate', 'heavy', 'severe'] as const).map((cat) => {
            const active = selectedCategory === cat;
            const meta = cat === 'all' ? null : CONGESTION_META[cat];
            return (
              <TouchableOpacity
                key={cat}
                style={[
                  styles.chip,
                  active && {
                    backgroundColor: meta ? meta.bg : COLORS.primaryDim,
                    borderColor: meta ? meta.color : COLORS.primary,
                  },
                ]}
                onPress={() => setSelectedCategory(cat)}
              >
                <Text
                  style={[
                    styles.chipText,
                    active && { color: meta ? meta.color : COLORS.primary },
                  ]}
                >
                  {cat === 'all' ? 'All Levels' : meta!.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <View style={styles.mapWrap}>
        <MapView
          ref={mapRef}
          style={styles.map}
          initialRegion={DELHI_NCR_REGION}
          customMapStyle={DARK_MAP_STYLE}
          showsUserLocation={permissionStatus === 'granted'}
          showsMyLocationButton={false}
        >
          <UrlTile
            urlTemplate="https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png"
            maximumZ={19}
            flipY={false}
          />

          {filteredSegments.map((seg) => {
            const color = CONGESTION_META[seg.congestionCategory].color;
            return (
              <React.Fragment key={seg.id}>
                <Circle
                  center={{ latitude: seg.latitude, longitude: seg.longitude }}
                  radius={750}
                  strokeColor={color}
                  fillColor={`${color}33`}
                  strokeWidth={1.5}
                />
                <Marker
                  coordinate={{ latitude: seg.latitude, longitude: seg.longitude }}
                  pinColor={color}
                  title={seg.name}
                  description={`${CONGESTION_META[seg.congestionCategory].label} (${Math.round(seg.congestionScore)}/100) · ${Math.round(seg.avgSpeedKmh)} km/h`}
                  onPress={() => focusSegment(seg)}
                />
              </React.Fragment>
            );
          })}

          {incidents.map((inc) => (
            <Marker
              key={inc.id}
              coordinate={{ latitude: inc.latitude, longitude: inc.longitude }}
              pinColor="#F43F5E"
              title={`[${inc.isSample ? 'Sample' : 'Community'}] ${inc.title}`}
              description={inc.locationName}
              onPress={() => {
                setSelectedSegment(null);
                setSelectedIncident(inc);
              }}
            />
          ))}
        </MapView>

        <View style={styles.bannerOverlay}>
          <ProvenanceBanner
            type="simulated"
            text="Baseline corridors use synthetic/historical simulation data, not live traffic sensors."
          />
        </View>

        <View style={styles.floatingControls}>
          <TouchableOpacity style={styles.fab} onPress={centerOnUser}>
            <Ionicons name="locate" size={20} color={COLORS.primary} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.fab}
            onPress={() => mapRef.current?.animateToRegion(DELHI_NCR_REGION, 450)}
          >
            <Ionicons name="expand-outline" size={20} color={COLORS.text} />
          </TouchableOpacity>
        </View>

        {loading && (
          <View style={styles.loadingPill}>
            <ActivityIndicator size="small" color={COLORS.primary} />
            <Text style={styles.loadingText}>Loading Delhi NCR corridors…</Text>
          </View>
        )}

        {error && !loading && (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryBtn} onPress={loadMapData}>
              <Text style={styles.retryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {selectedSegment && (
        <View style={styles.detailCard}>
          <View style={styles.detailTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.detailTitle}>{selectedSegment.name}</Text>
              <Text style={styles.detailSub}>
                {selectedSegment.corridor} · {selectedSegment.cityZone}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setSelectedSegment(null)}>
              <Ionicons name="close" size={20} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={styles.metricsRow}>
            <CongestionBadge
              category={selectedSegment.congestionCategory}
              score={selectedSegment.congestionScore}
            />
            <Text style={styles.metricText}>
              Avg Speed: <Text style={styles.metricBold}>{selectedSegment.avgSpeedKmh} km/h</Text>
            </Text>
            <Text style={styles.metricText}>
              Limit: <Text style={styles.metricBold}>{selectedSegment.speedLimitKmh} km/h</Text>
            </Text>
          </View>

          <Text style={styles.provenanceSmall}>
            Source: {selectedSegment.isSimulated ? 'Synthetic / Historical Sample' : 'Observed Sensor'} ·{' '}
            {selectedSegment.roadType.replace('_', ' ')} ({selectedSegment.lanes} lanes)
          </Text>

          <View style={styles.actionRow}>
            <TouchableOpacity
              style={styles.primaryAction}
              onPress={() =>
                navigation.navigate('Predict', {
                  presetOrigin: {
                    name: selectedSegment.name,
                    latitude: selectedSegment.latitude,
                    longitude: selectedSegment.longitude,
                  },
                })
              }
            >
              <Ionicons name="analytics-outline" size={16} color={COLORS.bg} />
              <Text style={styles.primaryActionText}>Predict From Here</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.secondaryAction}
              onPress={() =>
                navigation.navigate('Reports', {
                  presetLocation: {
                    name: selectedSegment.name,
                    latitude: selectedSegment.latitude,
                    longitude: selectedSegment.longitude,
                  },
                })
              }
            >
              <Ionicons name="warning-outline" size={16} color={COLORS.text} />
              <Text style={styles.secondaryActionText}>Report Incident</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {selectedIncident && (
        <View style={styles.detailCard}>
          <View style={styles.detailTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.detailTitle}>{selectedIncident.title}</Text>
              <Text style={styles.detailSub}>
                {selectedIncident.locationName} · {selectedIncident.isSample ? 'Sample Incident' : 'Community Report'}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setSelectedIncident(null)}>
              <Ionicons name="close" size={20} color={COLORS.textSecondary} />
            </TouchableOpacity>
          </View>
          <Text style={styles.incidentDesc}>{selectedIncident.description}</Text>
          <Text style={styles.provenanceSmall}>
            Category: {selectedIncident.category.replace('_', ' ')} · Severity: {selectedIncident.severity}
          </Text>
        </View>
      )}

      <Modal
        visible={legendVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLegendVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.legendCard}>
            <Text style={styles.legendTitle}>Traffic Intensity Legend</Text>
            {(['low', 'moderate', 'heavy', 'severe'] as const).map((cat) => {
              const m = CONGESTION_META[cat];
              return (
                <View key={cat} style={styles.legendRow}>
                  <View style={[styles.legendSwatch, { backgroundColor: m.color }]} />
                  <Text style={styles.legendLabel}>{m.label} Congestion</Text>
                  <Text style={styles.legendRange}>Score {m.range}</Text>
                </View>
              );
            })}
            <View style={styles.legendRow}>
              <View style={[styles.legendSwatch, { backgroundColor: '#F43F5E' }]} />
              <Text style={styles.legendLabel}>Reported Incident</Text>
              <Text style={styles.legendRange}>Sample / Community</Text>
            </View>
            <Text style={styles.legendAttr}>
              Map tiles © OpenStreetMap contributors / CARTO Dark Matter.
            </Text>
            <TouchableOpacity
              style={styles.legendClose}
              onPress={() => setLegendVisible(false)}
            >
              <Text style={styles.legendCloseText}>Got it</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  topPanel: {
    paddingHorizontal: 14,
    paddingTop: 6,
    paddingBottom: 10,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  headerTitle: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  headerSub: { color: COLORS.textSecondary, fontSize: 12, marginTop: 1 },
  headerActions: { flexDirection: 'row', gap: 8 },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    gap: 8,
  },
  searchInput: { flex: 1, color: COLORS.text, paddingVertical: 8, fontSize: 13 },
  chipsScroll: { marginTop: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
    marginRight: 8,
  },
  chipText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  mapWrap: { flex: 1, position: 'relative' },
  map: { flex: 1 },
  bannerOverlay: { position: 'absolute', top: 10, left: 10, right: 10 },
  floatingControls: {
    position: 'absolute',
    right: 12,
    bottom: 16,
    gap: 10,
  },
  fab: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  loadingPill: {
    position: 'absolute',
    bottom: 20,
    left: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  loadingText: { color: COLORS.text, fontSize: 12 },
  errorBanner: {
    position: 'absolute',
    bottom: 16,
    left: 14,
    right: 68,
    backgroundColor: COLORS.card,
    borderColor: COLORS.severe,
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  errorText: { flex: 1, color: COLORS.text, fontSize: 12 },
  retryBtn: {
    backgroundColor: COLORS.severe,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  retryText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  detailCard: {
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    padding: 14,
  },
  detailTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  detailTitle: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  detailSub: { color: COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  metricsRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 6, flexWrap: 'wrap' },
  metricText: { color: COLORS.textSecondary, fontSize: 12 },
  metricBold: { color: COLORS.text, fontWeight: '700' },
  provenanceSmall: { color: COLORS.textMuted, fontSize: 11, marginBottom: 10 },
  incidentDesc: { color: COLORS.text, fontSize: 13, marginBottom: 8 },
  actionRow: { flexDirection: 'row', gap: 10 },
  primaryAction: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.primary,
    paddingVertical: 10,
    borderRadius: 10,
  },
  primaryActionText: { color: COLORS.bg, fontWeight: '700', fontSize: 13 },
  secondaryAction: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 10,
    borderRadius: 10,
  },
  secondaryActionText: { color: COLORS.text, fontWeight: '600', fontSize: 13 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    padding: 20,
  },
  legendCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  legendTitle: { color: COLORS.text, fontSize: 17, fontWeight: '800', marginBottom: 14 },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  legendSwatch: { width: 14, height: 14, borderRadius: 7, marginRight: 10 },
  legendLabel: { flex: 1, color: COLORS.text, fontSize: 13, fontWeight: '600' },
  legendRange: { color: COLORS.textSecondary, fontSize: 12 },
  legendAttr: { color: COLORS.textMuted, fontSize: 11, marginTop: 12, lineHeight: 16 },
  legendClose: {
    marginTop: 14,
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  legendCloseText: { color: COLORS.bg, fontWeight: '700', fontSize: 14 },
});
