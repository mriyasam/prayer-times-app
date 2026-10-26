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
import { knownPlaces, needsHalalOnly } from '@/lib/known-places';
import { applyPublishedTimetable, fetchMasjidTimetable, PublishedTimetable } from '@/lib/masjid-timetables';
import { AppSettings, PrayerName, PrayerStatus, PrayerTimeItem, PurchaseItem, WorkSession } from '@/types';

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
  prayerSource: 'ISNA',
  selectedMasjid: null,
  jumuahTimes: [],
  prayerAdhans: {
    Fajr: { enabled: true, sound: 'FajrAdhan' },
    Dhuhr: { enabled: true, sound: 'NasserAlQatami' },
    Asr: { enabled: true, sound: 'NasserAlQatami' },
    Maghrib: { enabled: true, sound: 'NasserAlQatami' },
    Isha: { enabled: true, sound: 'NasserAlQatami' },
  },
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
  purchaseItems: PurchaseItem[];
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
  masjidJumuahTimes: number[];
  masjidTimesStatus: 'calculated' | 'loading' | 'live' | 'fallback';
  workSessions: WorkSession[];
  purchaseItems: PurchaseItem[];
  activeSession?: WorkSession;
  settings: AppSettings;
  insideWorkRadius: boolean;
  requestLocation: () => Promise<void>;
  getPrayerStatuses: (date: Date) => PrayerStatuses;
  savePrayerStatuses: (date: Date, values: PrayerStatuses) => void;
  toggleWorkSession: () => void;
  addPurchaseItem: (name: string) => void;
  togglePurchaseItem: (id: string) => void;
  removePurchaseItem: (id: string) => void;
  savePurchasePrice: (id: string, price: string, store: string) => void;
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
  const [purchaseItems, setPurchaseItems] = useState<PurchaseItem[]>([]);
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [publishedTimetable, setPublishedTimetable] = useState<PublishedTimetable | null>(null);
  const [masjidTimesStatus, setMasjidTimesStatus] = useState<AppContextValue['masjidTimesStatus']>('calculated');
  const [insideWorkRadius, setInsideWorkRadius] = useState(false);
  const wasInsideWorkRadius = useRef(false);
  const knownPlaceCoordinates = useRef<{ name: string; address: string; latitude: number; longitude: number }[] | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((value) => {
        if (!value) return;
        const parsed = JSON.parse(value) as Partial<StoredState>;
        setStatuses(parsed.statuses ?? {});
        setWorkSessions(parsed.workSessions ?? []);
        setPurchaseItems(parsed.purchaseItems ?? []);
        setSettings({
          ...defaultSettings,
          ...parsed.settings,
          calculationMethod: 'NorthAmerica',
          prayerAdhans: parsed.settings?.prayerAdhans ?? defaultSettings.prayerAdhans,
        });
      })
      .finally(() => setHydrated(true));
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ statuses, workSessions, purchaseItems, settings })).catch(() => {
      // Keep the current session usable if persistence temporarily fails.
    });
  }, [hydrated, purchaseItems, settings, statuses, workSessions]);

  const resolveLocationLabel = useCallback(async (current: Coordinates) => {
    if (!knownPlaceCoordinates.current) {
      const resolved = await Promise.all(knownPlaces.map(async (place) => {
        const results = await Location.geocodeAsync(place.address).catch(() => []);
        const match = results[0];
        return match ? { ...place, latitude: match.latitude, longitude: match.longitude } : null;
      }));
      knownPlaceCoordinates.current = resolved.filter((place): place is NonNullable<typeof place> => Boolean(place));
    }
    const nearest = knownPlaceCoordinates.current
      .map((place) => ({ ...place, distance: distanceMeters(current, place) }))
      .sort((left, right) => left.distance - right.distance)[0];
    if (nearest && nearest.distance <= 200) return `${nearest.name} • ${nearest.address}`;

    const places = await Location.reverseGeocodeAsync(current);
    const place = places[0];
    if (!place) return `${current.latitude.toFixed(5)}, ${current.longitude.toFixed(5)}`;
    const street = [place.streetNumber, place.street ?? place.name].filter(Boolean).join(' ');
    return [street, place.city, place.region].filter(Boolean).join(', ') || 'Current location';
  }, []);

  const loadLocation = useCallback(async () => {
    setLocationError(null);
    try {
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const nextCoordinates = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
      setCoordinates(nextCoordinates);
      setLocationLabel(await resolveLocationLabel(nextCoordinates));
    } catch {
      setLocationError('Location is unavailable. Check iPhone Location Services and try again.');
    }
  }, [resolveLocationLabel]);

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
      setLocationError('Location permission is needed for prayer times, Qibla, and named places.');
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

  const prayerCoordinates = useMemo(() => {
    if (settings.prayerSource === 'NearestMasjid' && settings.selectedMasjid) {
      return {
        latitude: settings.selectedMasjid.latitude,
        longitude: settings.selectedMasjid.longitude,
      };
    }
    return coordinates;
  }, [coordinates, settings.prayerSource, settings.selectedMasjid]);

  const calculatedPrayerTimes = useMemo(
    () => prayerCoordinates
      ? calculatePrayerTimes(prayerCoordinates.latitude, prayerCoordinates.longitude, settings)
      : [],
    [prayerCoordinates, settings],
  );

  useEffect(() => {
    const selectedMasjid = settings.selectedMasjid;
    if (settings.prayerSource !== 'NearestMasjid' || !selectedMasjid?.timetableSource) {
      return;
    }
    let active = true;
    Promise.resolve()
      .then(() => {
        if (active) setMasjidTimesStatus('loading');
        return fetchMasjidTimetable(selectedMasjid);
      })
      .then((timetable) => {
        if (!active) return;
        setPublishedTimetable(timetable);
        setMasjidTimesStatus(timetable ? 'live' : 'calculated');
      })
      .catch(() => {
        if (!active) return;
        setPublishedTimetable(null);
        setMasjidTimesStatus('fallback');
      });
    return () => { active = false; };
  }, [settings.prayerSource, settings.selectedMasjid]);

  const prayerTimes = useMemo(
    () => applyPublishedTimetable(
      calculatedPrayerTimes,
      publishedTimetable,
      settings.prayerSource === 'NearestMasjid' ? settings.selectedMasjid?.timetableSource : undefined,
    ),
    [calculatedPrayerTimes, publishedTimetable, settings.prayerSource, settings.selectedMasjid?.timetableSource],
  );

  const effectiveMasjidTimesStatus = settings.prayerSource === 'NearestMasjid' && settings.selectedMasjid?.timetableSource
    ? masjidTimesStatus
    : 'calculated';

  const nextPrayer = useMemo(
    () => prayerCoordinates
      ? getNextPrayer(prayerTimes, prayerCoordinates.latitude, prayerCoordinates.longitude, settings)
      : undefined,
    [prayerCoordinates, prayerTimes, settings],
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

  const addPurchaseItem = useCallback((name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setPurchaseItems((current) => [{
      id: `${Date.now()}`,
      name: trimmed,
      halalOnly: needsHalalOnly(trimmed),
      completed: false,
    }, ...current]);
  }, []);

  const togglePurchaseItem = useCallback((id: string) => {
    setPurchaseItems((current) => current.map((item) => item.id === id ? { ...item, completed: !item.completed } : item));
  }, []);

  const removePurchaseItem = useCallback((id: string) => {
    setPurchaseItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const savePurchasePrice = useCallback((id: string, price: string, store: string) => {
    setPurchaseItems((current) => current.map((item) => item.id === id ? {
      ...item,
      bestPrice: price.trim() || undefined,
      bestStore: store.trim() || undefined,
      priceCheckedAt: new Date().toISOString(),
    } : item));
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
    masjidJumuahTimes: effectiveMasjidTimesStatus === 'live' ? publishedTimetable?.jumuahTimes ?? [] : [],
    masjidTimesStatus: effectiveMasjidTimesStatus,
    workSessions,
    purchaseItems,
    activeSession: workSessions.find((session) => !session.clockOut),
    settings,
    insideWorkRadius,
    requestLocation,
    getPrayerStatuses,
    savePrayerStatuses,
    toggleWorkSession,
    addPurchaseItem,
    togglePurchaseItem,
    removePurchaseItem,
    savePurchasePrice,
    updateSettings,
  }), [
    hydrated,
    locationPermission,
    coordinates,
    locationLabel,
    locationError,
    prayerTimes,
    nextPrayer,
    publishedTimetable,
    effectiveMasjidTimesStatus,
    workSessions,
    purchaseItems,
    settings,
    insideWorkRadius,
    requestLocation,
    getPrayerStatuses,
    savePrayerStatuses,
    toggleWorkSession,
    addPurchaseItem,
    togglePurchaseItem,
    removePurchaseItem,
    savePurchasePrice,
    updateSettings,
  ]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp must be used within AppProvider');
  return value;
}
