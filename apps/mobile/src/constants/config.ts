import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

const STORAGE_KEY_API_URL = '@gridlock/api_base_url';

const LAN_HOST =
  (Constants.expoConfig?.extra?.defaultLanHost as string | undefined) || '10.7.9.120';

export const PRESET_API_URLS = {
  physicalAndroid: `http://${LAN_HOST}:4000`,
  androidEmulator: 'http://10.0.2.2:4000',
  localhost: 'http://localhost:4000',
};

export function getDefaultApiBaseUrl(): string {
  if (process.env.EXPO_PUBLIC_API_URL) {
    return process.env.EXPO_PUBLIC_API_URL;
  }
  if (Platform.OS === 'android') {
    // Physical Android devices use Mac LAN IP; emulators use 10.0.2.2
    return Constants.isDevice
      ? PRESET_API_URLS.physicalAndroid
      : PRESET_API_URLS.androidEmulator;
  }
  return PRESET_API_URLS.localhost;
}

export async function loadSavedApiBaseUrl(): Promise<string> {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY_API_URL);
    return saved || getDefaultApiBaseUrl();
  } catch {
    return getDefaultApiBaseUrl();
  }
}

export async function saveApiBaseUrl(url: string): Promise<string> {
  const normalized = url.trim().replace(/\/+$/, '');
  await AsyncStorage.setItem(STORAGE_KEY_API_URL, normalized);
  return normalized;
}

export const DELHI_NCR_REGION = {
  latitude: 28.595,
  longitude: 77.205,
  latitudeDelta: 0.24,
  longitudeDelta: 0.24,
};
