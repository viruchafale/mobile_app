import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LocationPickerModal } from '../components/LocationPickerModal';
import { ProvenanceBanner } from '../components/ProvenanceBanner';
import { DELHI_LOCATIONS, INCIDENT_CATEGORIES } from '../constants/corridors';
import { COLORS } from '../constants/theme';
import { useUserLocation } from '../hooks/useUserLocation';
import { MainTabParamList } from '../navigation/types';
import { api } from '../services/api';
import { IncidentCategory, IncidentRecord } from '../types';

type Props = BottomTabScreenProps<MainTabParamList, 'Reports'>;

const SEVERITIES = ['low', 'moderate', 'high', 'critical'] as const;

export function IncidentsScreen({ route }: Props) {
  const { latitude: gpsLat, longitude: gpsLng, refreshLocation } = useUserLocation();

  const [incidents, setIncidents] = useState<IncidentRecord[]>([]);
  const [filterCat, setFilterCat] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Report modal state
  const [modalVisible, setModalVisible] = useState(false);
  const [locPickerVisible, setLocPickerVisible] = useState(false);
  const [category, setCategory] = useState<IncidentCategory>('heavy_congestion');
  const [severity, setSeverity] = useState<(typeof SEVERITIES)[number]>('moderate');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState({
    name: DELHI_LOCATIONS[0].name,
    latitude: DELHI_LOCATIONS[0].latitude,
    longitude: DELHI_LOCATIONS[0].longitude,
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadIncidents = useCallback(async () => {
    setError(null);
    try {
      const res = await api.listIncidents(
        filterCat === 'all' ? undefined : { category: filterCat }
      );
      setIncidents(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load incidents.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filterCat]);

  useEffect(() => {
    loadIncidents();
  }, [loadIncidents]);

  useEffect(() => {
    if (route.params?.presetLocation) {
      setLocation(route.params.presetLocation);
      setModalVisible(true);
    }
  }, [route.params?.presetLocation]);

  const useCurrentGps = async () => {
    await refreshLocation();
    if (
      gpsLat !== null &&
      gpsLng !== null &&
      gpsLat >= 28.0 &&
      gpsLat <= 29.2 &&
      gpsLng >= 76.5 &&
      gpsLng <= 77.8
    ) {
      setLocation({
        name: `GPS (${gpsLat.toFixed(4)}, ${gpsLng.toFixed(4)})`,
        latitude: gpsLat,
        longitude: gpsLng,
      });
    } else {
      setFormError(
        'GPS outside Delhi NCR bounds or unavailable. Select a Delhi NCR junction instead.'
      );
    }
  };

  const submitReport = async () => {
    const cleanTitle = title.trim();
    const cleanDesc = description.trim();
    if (cleanTitle.length < 4) {
      setFormError('Please enter an incident title (at least 4 characters).');
      return;
    }
    if (cleanDesc.length < 6) {
      setFormError('Please enter a brief description (at least 6 characters).');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      await api.createIncident({
        category,
        title: cleanTitle,
        description: cleanDesc,
        locationName: location.name,
        latitude: location.latitude,
        longitude: location.longitude,
        severity,
      });
      setTitle('');
      setDescription('');
      setModalVisible(false);
      await loadIncidents();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Community Incidents</Text>
          <Text style={styles.subtitle}>
            {incidents.length} active & recent Delhi NCR reports
          </Text>
        </View>
        <TouchableOpacity
          style={styles.reportBtn}
          onPress={() => {
            setFormError(null);
            setModalVisible(true);
          }}
        >
          <Ionicons name="add" size={18} color={COLORS.bg} />
          <Text style={styles.reportBtnText}>Report</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterBar}
        contentContainerStyle={styles.filterContent}
      >
        <TouchableOpacity
          style={[styles.filterChip, filterCat === 'all' && styles.filterChipActive]}
          onPress={() => setFilterCat('all')}
        >
          <Text
            style={[styles.filterText, filterCat === 'all' && styles.filterTextActive]}
          >
            All
          </Text>
        </TouchableOpacity>
        {INCIDENT_CATEGORIES.map((cat) => (
          <TouchableOpacity
            key={cat.key}
            style={[styles.filterChip, filterCat === cat.key && styles.filterChipActive]}
            onPress={() => setFilterCat(cat.key)}
          >
            <Text
              style={[
                styles.filterText,
                filterCat === cat.key && styles.filterTextActive,
              ]}
            >
              {cat.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadIncidents();
            }}
            tintColor={COLORS.primary}
          />
        }
      >
        <ProvenanceBanner
          type="info"
          text="Reports tagged 'Sample' are pre-seeded demonstration items; 'Community' reports are live submissions persisted in the backend."
        />

        {loading && (
          <View style={styles.centerBox}>
            <ActivityIndicator size="small" color={COLORS.primary} />
          </View>
        )}

        {error && !loading && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {!loading && incidents.length === 0 && (
          <View style={styles.emptyBox}>
            <Ionicons name="checkmark-circle-outline" size={32} color={COLORS.low} />
            <Text style={styles.emptyText}>No incidents match this filter.</Text>
          </View>
        )}

        {incidents.map((inc) => {
          const sevColor =
            inc.severity === 'critical' || inc.severity === 'high'
              ? COLORS.severe
              : inc.severity === 'moderate'
              ? COLORS.moderate
              : COLORS.low;
          return (
            <View key={inc.id} style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.badgeRow}>
                  <View style={[styles.catBadge, { borderColor: sevColor }]}>
                    <Text style={[styles.catBadgeText, { color: sevColor }]}>
                      {inc.category.replace('_', ' ').toUpperCase()}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.sourceBadge,
                      inc.isSample ? styles.sampleBadge : styles.communityBadge,
                    ]}
                  >
                    <Text style={styles.sourceBadgeText}>
                      {inc.isSample ? 'Sample' : 'Community'}
                    </Text>
                  </View>
                </View>
                <Text style={styles.statusText}>{inc.status}</Text>
              </View>

              <Text style={styles.cardTitle}>{inc.title}</Text>
              <Text style={styles.cardDesc}>{inc.description}</Text>

              <View style={styles.cardFooter}>
                <Text style={styles.cardMeta}>
                  {inc.locationName} ({inc.latitude.toFixed(3)}, {inc.longitude.toFixed(3)})
                </Text>
                <Text style={styles.cardMeta}>
                  {new Date(inc.reportedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </Text>
              </View>
            </View>
          );
        })}
      </ScrollView>

      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Report Traffic Incident</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={22} color={COLORS.text} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={{ gap: 12 }}>
              <Text style={styles.fieldLabel}>Incident Category</Text>
              <View style={styles.catGrid}>
                {INCIDENT_CATEGORIES.map((c) => {
                  const active = category === c.key;
                  return (
                    <TouchableOpacity
                      key={c.key}
                      style={[styles.catOption, active && styles.catOptionActive]}
                      onPress={() => setCategory(c.key)}
                    >
                      <MaterialCommunityIcons
                        name={c.icon}
                        size={16}
                        color={active ? COLORS.primary : COLORS.textSecondary}
                      />
                      <Text
                        style={[
                          styles.catOptionText,
                          active && { color: COLORS.primary },
                        ]}
                      >
                        {c.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.fieldLabel}>Location</Text>
              <View style={styles.locRow}>
                <TouchableOpacity
                  style={styles.locBtn}
                  onPress={() => setLocPickerVisible(true)}
                >
                  <Ionicons name="location" size={16} color={COLORS.primary} />
                  <Text style={styles.locBtnText} numberOfLines={1}>
                    {location.name}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.gpsBtn} onPress={useCurrentGps}>
                  <Ionicons name="locate" size={16} color={COLORS.text} />
                  <Text style={styles.gpsBtnText}>GPS</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.fieldLabel}>Severity</Text>
              <View style={styles.sevRow}>
                {SEVERITIES.map((s) => (
                  <TouchableOpacity
                    key={s}
                    style={[styles.sevChip, severity === s && styles.sevChipActive]}
                    onPress={() => setSeverity(s)}
                  >
                    <Text
                      style={[
                        styles.sevText,
                        severity === s && { color: COLORS.primary },
                      ]}
                    >
                      {s.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLabel}>Title</Text>
              <TextInput
                style={styles.input}
                value={title}
                onChangeText={setTitle}
                placeholder="e.g., Waterlogging near Moolchand underpass"
                placeholderTextColor={COLORS.textMuted}
              />

              <Text style={styles.fieldLabel}>Description</Text>
              <TextInput
                style={[styles.input, { minHeight: 74, textAlignVertical: 'top' }]}
                value={description}
                onChangeText={setDescription}
                multiline
                placeholder="Describe lanes affected and expected traffic obstruction..."
                placeholderTextColor={COLORS.textMuted}
              />

              {formError && <Text style={styles.formError}>{formError}</Text>}

              <TouchableOpacity
                style={styles.submitBtn}
                onPress={submitReport}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator size="small" color={COLORS.bg} />
                ) : (
                  <Text style={styles.submitBtnText}>Submit Incident Report</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <LocationPickerModal
        visible={locPickerVisible}
        title="Select Incident Location"
        onClose={() => setLocPickerVisible(false)}
        onSelect={(loc) =>
          setLocation({
            name: loc.name,
            latitude: loc.latitude,
            longitude: loc.longitude,
          })
        }
      />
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
  subtitle: { color: COLORS.textSecondary, fontSize: 12, marginTop: 1 },
  reportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
  },
  reportBtnText: { color: COLORS.bg, fontWeight: '800', fontSize: 13 },
  filterBar: { maxHeight: 50, backgroundColor: COLORS.surface },
  filterContent: { paddingHorizontal: 14, paddingVertical: 8, gap: 8, alignItems: 'center' },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: { backgroundColor: COLORS.primaryDim, borderColor: COLORS.primary },
  filterText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  filterTextActive: { color: COLORS.primary },
  listContent: { padding: 14, gap: 10, paddingBottom: 30 },
  centerBox: { padding: 30, alignItems: 'center' },
  errorBox: {
    backgroundColor: COLORS.severeBg,
    borderColor: COLORS.severe,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  errorText: { color: COLORS.text, fontSize: 12 },
  emptyBox: { padding: 36, alignItems: 'center', gap: 8 },
  emptyText: { color: COLORS.textSecondary, fontSize: 13 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 6,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  badgeRow: { flexDirection: 'row', gap: 6 },
  catBadge: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  catBadgeText: { fontSize: 10, fontWeight: '800' },
  sourceBadge: {
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  sampleBadge: { backgroundColor: COLORS.warningBg },
  communityBadge: { backgroundColor: COLORS.lowBg },
  sourceBadgeText: { color: COLORS.text, fontSize: 10, fontWeight: '700' },
  statusText: { color: COLORS.textMuted, fontSize: 11, textTransform: 'capitalize' },
  cardTitle: { color: COLORS.text, fontSize: 15, fontWeight: '700', marginTop: 2 },
  cardDesc: { color: COLORS.textSecondary, fontSize: 13, lineHeight: 18 },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 6,
  },
  cardMeta: { color: COLORS.textMuted, fontSize: 11 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 16,
    maxHeight: '88%',
    borderTopWidth: 1,
    borderColor: COLORS.border,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  modalTitle: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  fieldLabel: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  catOptionActive: { backgroundColor: COLORS.primaryDim, borderColor: COLORS.primary },
  catOptionText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  locRow: { flexDirection: 'row', gap: 8 },
  locBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  locBtnText: { color: COLORS.text, fontSize: 13, flex: 1 },
  gpsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.cardElevated,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  gpsBtnText: { color: COLORS.text, fontSize: 12, fontWeight: '700' },
  sevRow: { flexDirection: 'row', gap: 8 },
  sevChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  sevChipActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primaryDim },
  sevText: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '700' },
  input: {
    backgroundColor: COLORS.card,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    color: COLORS.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  formError: { color: COLORS.severe, fontSize: 12, fontWeight: '600' },
  submitBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 14,
  },
  submitBtnText: { color: COLORS.bg, fontSize: 14, fontWeight: '800' },
});
