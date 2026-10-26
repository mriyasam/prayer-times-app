import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { calculatePrayerTimes, dayKey, getNextPrayer } from '@/lib/prayer-times';
import { AppSettings, PrayerName, PrayerStatus, PrayerTimeItem, WorkSession } from '@/types';

const STORAGE_KEY = 'darul-ilm-state-v1';

const defaultSettings: AppSettings = {
  madhab: 'Shafi',
  adhanAlerts: true,
  workReminders: true,
  sound: true,
  vibrate: true,
  temperatureUnit: '°F',
  workStartMinutes: 9 * 60,
  workEndMinutes: 17 * 60,
  remindBeforeMinutes: 10,
};

type Coordinates = { latitude: number; longitude: number };
type StoredState = {
  statuses: Record<string, Partial<Record<PrayerName, PrayerStatus>>>;
  workSessions: WorkSession[];
  settings: AppSettings;
};

type AppContextValue = {
  hydrated: boolean;
  locationPermission: Location.PermissionStatus | 'unknown';
  coordinates: Coordinates | null;
  locationLabel: string;
  locationError: string | null;
  prayerTimes: PrayerTimeItem[];
  nextPrayer?: PrayerTimeItem;
  todayStatuses: Partial<Record<PrayerName, PrayerStatus>>;
  workSessions: WorkSession[];
  activeSession?: WorkSession;
  settings: AppSettings;
  requestLocation: () => Promise<void>;
  setPrayerStatus: (prayer: PrayerName, status: PrayerStatus) => void;
  toggleWorkSession: () => void;
  updateSettings: (values: Partial<AppSettings>) => void;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: PropsWithChildren) {
  const [hydrated, setHydrated] = useState(false);
  const [locationPermission, setLocationPermission] = useState<Location.PermissionStatus | 'unknown'>('unknown');
  const [coordinates, setCoordinates] = useState<Coordinates | null>(null);
  const [locationLabel, setLocationLabel] = useState('Current location');
  const [locationError, setLocationError] = useState<string | null>(null);
  const [statuses, setStatuses] = useState<StoredState['statuses']>({});
  const [workSessions, setWorkSessions] = useState<WorkSession[]>([]);
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((value) => {
        if (!value) return;
        const parsed = JSON.parse(value) as Partial<StoredState>;
        setStatuses(parsed.statuses ?? {});
        setWorkSessions(parsed.workSessions ?? []);
        setSettings({ ...defaultSettings, ...parsed.settings });
      })
      .finally(() => setHydrated(true));
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ statuses, workSessions, settings })).catch(() => {
      // Keep the current session usable if persistence temporarily fails.
    });
  }, [hydrated, settings, statuses, workSessions]);

  const loadLocation = useCallback(async () => {
    setLocationError(null);
    try {
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const nextCoordinates = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
      setCoordinates(nextCoordinates);
      const places = await Location.reverseGeocodeAsync(nextCoordinates);
      const place = places[0];
      if (place) {
        setLocationLabel([place.city, place.region].filter(Boolean).join(', ') || 'Current location');
      }
    } catch {
      setLocationError('Location is unavailable. Check iPhone Location Services and try again.');
    }
  }, []);

  useEffect(() => {
    Location.getForegroundPermissionsAsync().then((result) => {
      setLocationPermission(result.status);
      if (result.status === Location.PermissionStatus.GRANTED) loadLocation();
    });
  }, [loadLocation]);

  const requestLocation = useCallback(async () => {
    const result = await Location.requestForegroundPermissionsAsync();
    setLocationPermission(result.status);
    if (result.status === Location.PermissionStatus.GRANTED) {
      await loadLocation();
    } else {
      setLocationError('Location permission is needed for prayer times and Qibla.');
    }
  }, [loadLocation]);

  const prayerTimes = useMemo(
    () => coordinates
      ? calculatePrayerTimes(coordinates.latitude, coordinates.longitude, settings)
      : [],
    [coordinates, settings],
  );

  const nextPrayer = useMemo(
    () => coordinates
      ? getNextPrayer(prayerTimes, coordinates.latitude, coordinates.longitude, settings)
      : undefined,
    [coordinates, prayerTimes, settings],
  );

  const setPrayerStatus = useCallback((prayer: PrayerName, status: PrayerStatus) => {
    const key = dayKey();
    setStatuses((current) => ({ ...current, [key]: { ...current[key], [prayer]: status } }));
  }, []);

  const toggleWorkSession = useCallback(() => {
    setWorkSessions((current) => {
      const activeIndex = current.findIndex((session) => !session.clockOut);
      if (activeIndex >= 0) {
        return current.map((session, index) =>
          index === activeIndex ? { ...session, clockOut: new Date().toISOString() } : session,
        );
      }
      return [{ id: `${Date.now()}`, clockIn: new Date().toISOString() }, ...current];
    });
  }, []);

  const updateSettings = useCallback((values: Partial<AppSettings>) => {
    setSettings((current) => ({ ...current, ...values }));
  }, []);

  const value = useMemo<AppContextValue>(() => ({
    hydrated,
    locationPermission,
    coordinates,
    locationLabel,
    locationError,
    prayerTimes,
    nextPrayer,
    todayStatuses: statuses[dayKey()] ?? {},
    workSessions,
    activeSession: workSessions.find((session) => !session.clockOut),
    settings,
    requestLocation,
    setPrayerStatus,
    toggleWorkSession,
    updateSettings,
  }), [
    hydrated,
    locationPermission,
    coordinates,
    locationLabel,
    locationError,
    prayerTimes,
    nextPrayer,
    statuses,
    workSessions,
    settings,
    requestLocation,
    setPrayerStatus,
    toggleWorkSession,
    updateSettings,
  ]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp must be used within AppProvider');
  return value;
}
