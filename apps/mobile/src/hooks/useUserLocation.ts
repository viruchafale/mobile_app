import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';

export interface UserLocationState {
  latitude: number | null;
  longitude: number | null;
  permissionStatus: 'undetermined' | 'granted' | 'denied';
  loading: boolean;
  error: string | null;
  refreshLocation: () => Promise<void>;
}

export function useUserLocation(): UserLocationState {
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [permissionStatus, setPermissionStatus] = useState<
    'undetermined' | 'granted' | 'denied'
  >('undetermined');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshLocation = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setPermissionStatus('denied');
        setError('Location permission denied. Centered on Delhi NCR.');
        return;
      }
      setPermissionStatus('granted');
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      setLatitude(pos.coords.latitude);
      setLongitude(pos.coords.longitude);
    } catch {
      setError('Unable to read GPS coordinates on this device.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshLocation();
  }, [refreshLocation]);

  return {
    latitude,
    longitude,
    permissionStatus,
    loading,
    error,
    refreshLocation,
  };
}
