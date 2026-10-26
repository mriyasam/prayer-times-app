import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import {
  createContext,
  PropsWithChildren,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Vibration } from 'react-native';

import { calculatePrayerTimes, dayKey, getNextPrayer } from '@/lib/prayer-times';
import { AppSettings, PrayerName, PrayerStatus, PrayerTimeItem, WorkSession } from '@/types';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const STORAGE_KEY = 'darul-ilm-state-v1';

const defaultSettings: AppSettings = {
  madhab: 'Shafi',
  calculationMethod: 'NorthAmerica',
  jumuahTimes: [],
  adhanAlerts: true,
  workReminders: true,
  sound: true,
  vibrate: true,
  temperatureUnit: '°F',
  workStartMinutes: 9 * 60,
  workEndMinutes: 17 * 60,
  remindBeforeMinutes: 10,
  workRadiusMeters: 100,
  workLocation: null,
};

type Coordinates = { latitude: number; longitude: number };
type PrayerStatuses = Partial<Record<PrayerName, PrayerStatus>>;
type StoredState = {
  statuses: Record<string, PrayerStatuses>;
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
  workSessions: WorkSession[];
  activeSession?: WorkSession;
  settings: AppSettings;
  insideWorkRadius: boolean;
  requestLocation: () => Promise<void>;
  getPrayerStatuses: (date: Date) => PrayerStatuses;
  savePrayerStatuses: (date: Date, values: PrayerStatuses) => void;
  toggleWorkSession: () => void;
  updateSettings: (values: Partial<AppSettings>) => void;
};

const AppContext = createContext<AppContextValue | null>(null);

function distanceMeters(from: Coordinates, to: Coordinates) {
  const earthRadius = 6371000;
  const toRadians = (value: number) => value * Math.PI / 180;
  const latitudeDelta = toRadians(to.latitude - from.latitude);
  const longitudeDelta = toRadians(to.longitude - from.longitude);
  const a = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(toRadians(from.latitude)) * Math.cos(toRadians(to.latitude)) * Math.sin(longitudeDelta / 2) ** 2;
  return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function AppProvider({ children }: PropsWithChildren) {
  const [hydrated, setHydrated] = useState(false);
  const [locationPermission, setLocationPermission] = useState<Location.PermissionStatus | 'unknown'>('unknown');
  const [coordinates, setCoordinates] = useState<Coordinates | null>(null);
  const [locationLabel, setLocationLabel] = useState('Current location');
  const [locationError, setLocationError] = useState<string | null>(null);
  const [statuses, setStatuses] = useState<StoredState['statuses']>({});
  const [workSessions, setWorkSessions] = useState<WorkSession[]>([]);
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [insideWorkRadius, setInsideWorkRadius] = useState(false);
  const wasInsideWorkRadius = useRef(false);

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

  useEffect(() => {
    const workLocation = settings.workLocation;
    if (!settings.workReminders || !workLocation || locationPermission !== Location.PermissionStatus.GRANTED) {
      wasInsideWorkRadius.current = false;
      return;
    }

    let subscription: Location.LocationSubscription | undefined;
    Notifications.requestPermissionsAsync().catch(() => undefined);
    Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, distanceInterval: 20 },
      async (position) => {
        const current = { latitude: position.coords.latitude, longitude: position.coords.longitude };
        const inside = distanceMeters(current, workLocation) <= settings.workRadiusMeters;
        setInsideWorkRadius(inside);
        if (inside && !wasInsideWorkRadius.current) {
          if (settings.vibrate) Vibration.vibrate([0, 300, 150, 300]);
          await Notifications.scheduleNotificationAsync({
            content: {
              title: 'You arrived at work',
              body: `You are within ${settings.workRadiusMeters} m of ${workLocation.verifiedAddress}.`,
              sound: settings.sound ? 'default' : undefined,
            },
            trigger: null,
          }).catch(() => undefined);
        }
        wasInsideWorkRadius.current = inside;
      },
    ).then((value) => { subscription = value; }).catch(() => undefined);

    return () => subscription?.remove();
  }, [locationPermission, settings.sound, settings.vibrate, settings.workLocation, settings.workRadiusMeters, settings.workReminders]);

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

  const getPrayerStatuses = useCallback((date: Date) => statuses[dayKey(date)] ?? {}, [statuses]);

  const savePrayerStatuses = useCallback((date: Date, values: PrayerStatuses) => {
    setStatuses((current) => ({ ...current, [dayKey(date)]: values }));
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
    workSessions,
    activeSession: workSessions.find((session) => !session.clockOut),
    settings,
    insideWorkRadius,
    requestLocation,
    getPrayerStatuses,
    savePrayerStatuses,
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
    workSessions,
    settings,
    insideWorkRadius,
    requestLocation,
    getPrayerStatuses,
    savePrayerStatuses,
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
