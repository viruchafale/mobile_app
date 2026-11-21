import { Ionicons } from '@expo/vector-icons';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { CompositeScreenProps } from '@react-navigation/native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CongestionBadge } from '../components/CongestionBadge';
import { LocationPickerModal } from '../components/LocationPickerModal';
import { ProvenanceBanner } from '../components/ProvenanceBanner';
import { DELHI_LOCATIONS } from '../constants/corridors';
import { COLORS, CONGESTION_META } from '../constants/theme';
import { MainTabParamList, RootStackParamList } from '../navigation/types';
import { api } from '../services/api';
import { TrafficPredictionRecord } from '../types';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Predict'>,
  NativeStackScreenProps<RootStackParamList>
>;

const TIME_PRESETS = [
  { label: 'Morning Rush (09:30)', time: '09:30' },
  { label: 'Midday (13:30)', time: '13:30' },
  { label: 'Evening Peak (18:45)', time: '18:45' },
  { label: 'Late Night (23:00)', time: '23:00' },
];

export function PredictScreen({ navigation, route }: Props) {
  const [origin, setOrigin] = useState({
    name: DELHI_LOCATIONS[0].name,
    latitude: DELHI_LOCATIONS[0].latitude,
    longitude: DELHI_LOCATIONS[0].longitude,
  });
  const [destination, setDestination] = useState({
    name: DELHI_LOCATIONS[7].name,
    latitude: DELHI_LOCATIONS[7].latitude,
    longitude: DELHI_LOCATIONS[7].longitude,
  });

  const todayStr = new Date().toISOString().slice(0, 10);
  const [dateInput, setDateInput] = useState(todayStr);
  const [timeInput, setTimeInput] = useState('09:30');
  const [rainWeather, setRainWeather] = useState(false);
  const [incidentFlag, setIncidentFlag] = useState(false);

  const [pickerTarget, setPickerTarget] = useState<'origin' | 'destination' | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TrafficPredictionRecord | null>(null);

  useEffect(() => {
    if (route.params?.presetOrigin) {
      setOrigin(route.params.presetOrigin);
    }
  }, [route.params?.presetOrigin]);

  const buildIsoDeparture = () => {
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())
      ? dateInput.trim()
      : todayStr;
    const cleanTime = /^\d{2}:\d{2}$/.test(timeInput.trim())
      ? timeInput.trim()
      : '09:30';
    return `${cleanDate}T${cleanTime}:00+05:30`;
  };

  const handlePredict = async () => {
    if (
      Math.abs(origin.latitude - destination.latitude) < 0.001 &&
      Math.abs(origin.longitude - destination.longitude) < 0.001
    ) {
      setError('Origin and destination should be different Delhi NCR locations.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const pred = await api.createPrediction({
        originName: origin.name,
        originLat: origin.latitude,
        originLng: origin.longitude,
        destinationName: destination.name,
        destinationLat: destination.latitude,
        destinationLng: destination.longitude,
        departureTime: buildIsoDeparture(),
        weatherSeverity: rainWeather ? 0.65 : 0.05,
        hasIncident: incidentFlag,
      });
      setResult(pred);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Prediction failed. Check backend connectivity.'
      );
    } finally {
      setLoading(false);
    }
  };

  const swapEndpoints = () => {
    const prevOrigin = origin;
    setOrigin(destination);
    setDestination(prevOrigin);
  };

  const openRouteCompare = () => {
    navigation.navigate('RouteCompare', {
      originName: origin.name,
      originLat: origin.latitude,
      originLng: origin.longitude,
      destinationName: destination.name,
      destinationLat: destination.latitude,
      destinationLng: destination.longitude,
      departureTime: buildIsoDeparture(),
    });
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>Future Traffic Forecast</Text>
            <Text style={styles.subtitle}>XGBoost spatio-temporal corridor prediction</Text>
          </View>
          <TouchableOpacity style={styles.routeHeaderBtn} onPress={openRouteCompare}>
            <Ionicons name="git-branch-outline" size={16} color={COLORS.primary} />
            <Text style={styles.routeHeaderText}>Routes</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionLabel}>ROUTE CORRIDOR</Text>

          <TouchableOpacity
            style={styles.locSelector}
            onPress={() => setPickerTarget('origin')}
          >
            <Ionicons name="radio-button-on" size={16} color={COLORS.low} />
            <View style={{ flex: 1 }}>
              <Text style={styles.locHint}>Origin</Text>
              <Text style={styles.locValue}>{origin.name}</Text>
            </View>
            <Ionicons name="chevron-down" size={18} color={COLORS.textMuted} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.swapBtn} onPress={swapEndpoints}>
            <Ionicons name="swap-vertical" size={16} color={COLORS.primary} />
            <Text style={styles.swapText}>Swap Origin & Destination</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.locSelector}
            onPress={() => setPickerTarget('destination')}
          >
            <Ionicons name="location" size={16} color={COLORS.severe} />
            <View style={{ flex: 1 }}>
              <Text style={styles.locHint}>Destination</Text>
              <Text style={styles.locValue}>{destination.name}</Text>
            </View>
            <Ionicons name="chevron-down" size={18} color={COLORS.textMuted} />
          </TouchableOpacity>

          <Text style={[styles.sectionLabel, { marginTop: 14 }]}>DEPARTURE WINDOW</Text>
          <View style={styles.dateTimeRow}>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Date (YYYY-MM-DD)</Text>
              <TextInput
                style={styles.input}
                value={dateInput}
                onChangeText={setDateInput}
                placeholder="2026-11-26"
                placeholderTextColor={COLORS.textMuted}
              />
            </View>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Time (HH:MM 24h)</Text>
              <TextInput
                style={styles.input}
                value={timeInput}
                onChangeText={setTimeInput}
                placeholder="09:30"
                placeholderTextColor={COLORS.textMuted}
              />
            </View>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.presetScroll}>
            {TIME_PRESETS.map((p) => (
              <TouchableOpacity
                key={p.time}
                style={[styles.presetChip, timeInput === p.time && styles.presetChipActive]}
                onPress={() => setTimeInput(p.time)}
              >
                <Text
                  style={[
                    styles.presetText,
                    timeInput === p.time && styles.presetTextActive,
                  ]}
                >
                  {p.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <View style={styles.toggles}>
            <View style={styles.toggleRow}>
              <Text style={styles.toggleLabel}>Simulate Monsoon / Poor Visibility</Text>
              <Switch
                value={rainWeather}
                onValueChange={setRainWeather}
                thumbColor={rainWeather ? COLORS.primary : '#94a3b8'}
                trackColor={{ false: COLORS.border, true: COLORS.primaryDim }}
              />
            </View>
            <View style={styles.toggleRow}>
              <Text style={styles.toggleLabel}>Assume Corridor Obstruction</Text>
              <Switch
                value={incidentFlag}
                onValueChange={setIncidentFlag}
                thumbColor={incidentFlag ? COLORS.heavy : '#94a3b8'}
                trackColor={{ false: COLORS.border, true: COLORS.heavyBg }}
              />
            </View>
          </View>

          <View style={styles.ctaRow}>
            <TouchableOpacity
              style={styles.predictBtn}
              onPress={handlePredict}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator size="small" color={COLORS.bg} />
              ) : (
                <>
                  <Ionicons name="sparkles" size={17} color={COLORS.bg} />
                  <Text style={styles.predictBtnText}>Run ML Forecast</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity style={styles.compareBtn} onPress={openRouteCompare}>
              <Ionicons name="map-outline" size={17} color={COLORS.primary} />
              <Text style={styles.compareBtnText}>Compare Routes</Text>
            </TouchableOpacity>
          </View>
        </View>

        {error && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}

        {result && (
          <View style={styles.resultCard}>
            <ProvenanceBanner
              type="simulated"
              text={
                result.isSimulated
                  ? `Experimental prediction from ${result.modelName} v${result.modelVersion} trained on synthetic Delhi NCR traffic patterns.`
                  : 'Prediction from historical observed data.'
              }
            />

            <View style={styles.resultMain}>
              <View>
                <Text style={styles.etaLabel}>Estimated Duration ({result.distanceKm} km)</Text>
                <Text style={styles.etaValue}>{result.estimatedDurationMin} min</Text>
                <Text style={styles.delayText}>
                  Expected delay: +{result.expectedDelayMin} min · ~{result.predictedSpeedKmh} km/h
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 6 }}>
                <CongestionBadge
                  category={result.predictedCategory}
                  score={result.predictedCongestionScore}
                />
                <Text style={styles.confText}>
                  Confidence: {Math.round(result.confidenceScore * 100)}%
                </Text>
              </View>
            </View>

            <Text style={styles.explanation}>{result.explanation}</Text>

            <Text style={styles.subHeading}>Multi-Horizon Outlook</Text>
            <View style={styles.horizonsRow}>
              {result.horizons.map((h) => {
                const c = CONGESTION_META[h.predicted_category].color;
                return (
                  <View key={h.horizon_minutes} style={styles.horizonTile}>
                    <Text style={styles.horizonTime}>
                      {h.horizon_minutes === 0 ? 'Depart' : `+${h.horizon_minutes}m`}
                    </Text>
                    <Text style={[styles.horizonScore, { color: c }]}>
                      {Math.round(h.predicted_congestion_score)}
                    </Text>
                    <Text style={styles.horizonDur}>{h.estimated_duration_min}m</Text>
                  </View>
                );
              })}
            </View>

            <Text style={styles.subHeading}>Key Influencing Factors</Text>
            {result.influencingFactors.map((f, i) => (
              <View key={i} style={styles.factorRow}>
                <View
                  style={[
                    styles.factorDot,
                    {
                      backgroundColor:
                        f.impact === 'high' ? COLORS.heavy : COLORS.primary,
                    },
                  ]}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.factorTitle}>{f.factor}</Text>
                  <Text style={styles.factorDetail}>{f.detail}</Text>
                </View>
              </View>
            ))}

            <Text style={styles.timestampText}>
              Predicted at {new Date(result.predictionTimestamp).toLocaleTimeString()}
            </Text>
          </View>
        )}
      </ScrollView>

      <LocationPickerModal
        visible={pickerTarget !== null}
        title={pickerTarget === 'origin' ? 'Select Origin' : 'Select Destination'}
        onClose={() => setPickerTarget(null)}
        onSelect={(loc) => {
          const picked = {
            name: loc.name,
            latitude: loc.latitude,
            longitude: loc.longitude,
          };
          if (pickerTarget === 'origin') setOrigin(picked);
          else setDestination(picked);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 14, paddingBottom: 32, gap: 14 },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: COLORS.text, fontSize: 20, fontWeight: '800' },
  subtitle: { color: COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  routeHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.primaryDim,
    borderColor: COLORS.primary,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  routeHeaderText: { color: COLORS.primary, fontWeight: '700', fontSize: 12 },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 8,
  },
  locSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.card,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  locHint: { color: COLORS.textMuted, fontSize: 11 },
  locValue: { color: COLORS.text, fontSize: 14, fontWeight: '700', marginTop: 1 },
  swapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    gap: 4,
    paddingVertical: 6,
  },
  swapText: { color: COLORS.primary, fontSize: 12, fontWeight: '600' },
  dateTimeRow: { flexDirection: 'row', gap: 10 },
  inputGroup: { flex: 1 },
  inputLabel: { color: COLORS.textSecondary, fontSize: 11, marginBottom: 4 },
  input: {
    backgroundColor: COLORS.card,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    color: COLORS.text,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 14,
  },
  presetScroll: { marginTop: 10 },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginRight: 8,
  },
  presetChipActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primaryDim },
  presetText: { color: COLORS.textSecondary, fontSize: 11, fontWeight: '600' },
  presetTextActive: { color: COLORS.primary },
  toggles: { marginTop: 12, gap: 4 },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  toggleLabel: { color: COLORS.textSecondary, fontSize: 13 },
  ctaRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  predictBtn: {
    flex: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 12,
  },
  predictBtnText: { color: COLORS.bg, fontWeight: '800', fontSize: 14 },
  compareBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.card,
    borderColor: COLORS.primary,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
  },
  compareBtnText: { color: COLORS.primary, fontWeight: '700', fontSize: 13 },
  errorBox: {
    backgroundColor: COLORS.severeBg,
    borderColor: COLORS.severe,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  errorText: { color: COLORS.text, fontSize: 13 },
  resultCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 12,
  },
  resultMain: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
  },
  etaLabel: { color: COLORS.textSecondary, fontSize: 12 },
  etaValue: { color: COLORS.text, fontSize: 28, fontWeight: '800', marginTop: 2 },
  delayText: { color: COLORS.textSecondary, fontSize: 12, marginTop: 2 },
  confText: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '600' },
  explanation: {
    color: COLORS.text,
    fontSize: 13,
    lineHeight: 19,
    backgroundColor: COLORS.card,
    padding: 12,
    borderRadius: 10,
  },
  subHeading: { color: COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
  horizonsRow: { flexDirection: 'row', gap: 8 },
  horizonTile: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderRadius: 10,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  horizonTime: { color: COLORS.textMuted, fontSize: 11, fontWeight: '600' },
  horizonScore: { fontSize: 18, fontWeight: '800', marginVertical: 2 },
  horizonDur: { color: COLORS.text, fontSize: 12 },
  factorRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  factorDot: { width: 8, height: 8, borderRadius: 4, marginTop: 5 },
  factorTitle: { color: COLORS.text, fontSize: 13, fontWeight: '600' },
  factorDetail: { color: COLORS.textSecondary, fontSize: 12 },
  timestampText: { color: COLORS.textMuted, fontSize: 11, textAlign: 'right' },
});
