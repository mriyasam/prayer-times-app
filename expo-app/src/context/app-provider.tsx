import AsyncStorage from '@react-native-async-storage/async-storage';
import type { User } from '@supabase/supabase-js';
import * as AppleAuthentication from 'expo-apple-authentication';
import { makeRedirectUri } from 'expo-auth-session';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as WebBrowser from 'expo-web-browser';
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
import { AppState, Platform, Vibration } from 'react-native';

import { calculatePrayerTimes, dayKey, formatTime, getNextPrayer, getUpcomingPrayerItems } from '@/lib/prayer-times';
import { addressesMatch, assignedWorkPlaceForEmail, knownPlaces, needsHalalOnly } from '@/lib/known-places';
import { applyPublishedTimetable, fetchMasjidTimetable, PublishedTimetable } from '@/lib/masjid-timetables';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { AppSettings, PrayerName, PrayerStatus, PrayerTimeItem, PurchaseHistoryEntry, PurchaseItem, PurchasePriceOffer, TrackablePrayer, WorkSession } from '@/types';

WebBrowser.maybeCompleteAuthSession();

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
  prayerReminderMinutes: 0,
  workReminders: true,
  autoWorkTracking: true,
  sound: true,
  vibrate: true,
  temperatureUnit: '°F',
  workStartMinutes: 9 * 60,
  workEndMinutes: 17 * 60,
  remindBeforeMinutes: 10,
  workRadiusMeters: 100,
  workLocation: null,
  favoritePlaces: [],
};

type Coordinates = { latitude: number; longitude: number };
type LocationDetails = { label: string; address: string; city: string };
type PrayerStatuses = Partial<Record<PrayerName, PrayerStatus>>;
type MissedPrayerDay = { date: Date; prayers: TrackablePrayer[] };
type PurchaseHousehold = { id: string; code: string };
type PurchaseSyncStatus = 'local' | 'connecting' | 'syncing' | 'synced' | 'error';
type AppAuthStatus = 'checking' | 'signed-out' | 'signed-in';
type PurchaseItemRow = {
  id: string;
  name: string;
  halal_only: boolean;
  completed: boolean;
  best_price: string | null;
  best_store: string | null;
  price_checked_at: string | null;
  crawl_price?: string | null;
  crawl_store?: string | null;
  crawl_brand?: string | null;
  crawl_checked_at?: string | null;
  crawl_offers?: PurchasePriceOffer[] | null;
};
type StoredState = {
  statuses: Record<string, PrayerStatuses>;
  workSessions: WorkSession[];
  purchaseItems: PurchaseItem[];
  purchaseHistory: PurchaseHistoryEntry[];
  purchaseHousehold: PurchaseHousehold | null;
  settings: AppSettings;
};

type AppContextValue = {
  hydrated: boolean;
  locationPermission: Location.PermissionStatus | 'unknown';
  coordinates: Coordinates | null;
  locationLabel: string;
  locationAddress: string;
  cityName: string;
  currentTemperatureC: number | null;
  altitudeMeters: number | null;
  altitudeAccuracyMeters: number | null;
  locationRefreshing: boolean;
  locationError: string | null;
  prayerTimes: PrayerTimeItem[];
  nextPrayer?: PrayerTimeItem;
  upcomingPrayers: PrayerTimeItem[];
  masjidJumuahTimes: number[];
  masjidTimesStatus: 'calculated' | 'loading' | 'live' | 'fallback';
  workSessions: WorkSession[];
  purchaseItems: PurchaseItem[];
  purchaseHistory: PurchaseHistoryEntry[];
  purchaseHousehold: PurchaseHousehold | null;
  purchaseSyncStatus: PurchaseSyncStatus;
  purchaseSyncError: string | null;
  authStatus: AppAuthStatus;
  authEmail: string | null;
  authError: string | null;
  activeSession?: WorkSession;
  settings: AppSettings;
  insideWorkRadius: boolean;
  requestLocation: () => Promise<void>;
  refreshPrayerData: () => Promise<void>;
  getPrayerStatuses: (date: Date) => PrayerStatuses;
  getRecentMissedPrayerDays: (limit?: number) => MissedPrayerDay[];
  savePrayerStatuses: (date: Date, values: PrayerStatuses) => Promise<boolean>;
  toggleWorkSession: () => void;
  updateWorkSession: (id: string, clockIn: string, clockOut: string) => void;
  deleteWorkSession: (id: string) => void;
  addPurchaseItem: (name: string) => void;
  togglePurchaseItem: (id: string) => void;
  removePurchaseItem: (id: string) => void;
  savePurchasePrice: (id: string, price: string, store: string) => void;
  createPurchaseHousehold: () => Promise<string | null>;
  joinPurchaseHousehold: (code: string) => Promise<boolean>;
  signIn: (email: string, password: string) => Promise<boolean>;
  createAccount: (email: string, password: string) => Promise<boolean>;
  signInWithApple: () => Promise<boolean>;
  signInWithGoogle: () => Promise<boolean>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<boolean>;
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

function prayerRefreshSlot(date: Date) {
  const boundary = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  if (date.getHours() < 6) {
    boundary.setDate(boundary.getDate() - 1);
    boundary.setHours(18);
  } else if (date.getHours() < 18) {
    boundary.setHours(6);
  } else {
    boundary.setHours(18);
  }
  return boundary.getTime();
}

function rowToPurchaseItem(row: PurchaseItemRow): PurchaseItem {
  return {
    id: row.id,
    name: row.name,
    halalOnly: row.halal_only,
    completed: row.completed,
    bestPrice: row.best_price ?? undefined,
    bestStore: row.best_store ?? undefined,
    priceCheckedAt: row.price_checked_at ?? undefined,
    crawlPrice: row.crawl_price ?? undefined,
    crawlStore: row.crawl_store ?? undefined,
    crawlBrand: row.crawl_brand ?? undefined,
    crawlCheckedAt: row.crawl_checked_at ?? undefined,
    crawlOffers: Array.isArray(row.crawl_offers) ? row.crawl_offers : undefined,
  };
}

function normalizeStoredPrayerStatuses(value: Record<string, PrayerStatuses>) {
  return Object.fromEntries(Object.entries(value).map(([date, prayerValues]) => [
    date,
    Object.fromEntries(Object.entries(prayerValues).map(([prayer, status]) => [
      prayer,
      (status as string) === 'Done' ? 'On time' : status,
    ])),
  ])) as Record<string, PrayerStatuses>;
}

function dateFromDayKey(key: string) {
  const [year, month, date] = key.split('-').map(Number);
  return new Date(year, month - 1, date);
}

function databaseDayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function isAllowedLoginEmail(email: string | null | undefined) {
  return /^[^@\s]+@mriyas\.com$/i.test(email?.trim() ?? '');
}

function isAppleAuthUser(user: User | null | undefined) {
  const provider = user?.app_metadata?.provider;
  const providers = user?.app_metadata?.providers;
  return provider === 'apple' || (Array.isArray(providers) && providers.includes('apple'));
}

function isAllowedAuthUser(user: User | null | undefined) {
  return Boolean(user && (isAllowedLoginEmail(user.email) || isAppleAuthUser(user)));
}

function authUserLabel(user: User | null | undefined) {
  return user?.email ?? (isAppleAuthUser(user) ? 'Apple account' : null);
}

function authTokensFromUrl(url: string) {
  const fragment = url.includes('#') ? url.slice(url.indexOf('#') + 1) : '';
  const query = url.includes('?') ? url.slice(url.indexOf('?') + 1).split('#')[0] : '';
  const params = new URLSearchParams(fragment || query);
  return {
    accessToken: params.get('access_token'),
    refreshToken: params.get('refresh_token'),
    error: params.get('error_description') ?? params.get('error'),
  };
}

function authErrorMessage(message: string) {
  if (/not authorized|smtp/i.test(message)) {
    return 'Supabase cannot send the confirmation email yet. Connect mriyas.com email delivery in Settings, or use Google sign-in in the hosted app.';
  }
  return message;
}

export function AppProvider({ children }: PropsWithChildren) {
  const [hydrated, setHydrated] = useState(false);
  const [locationPermission, setLocationPermission] = useState<Location.PermissionStatus | 'unknown'>('unknown');
  const [coordinates, setCoordinates] = useState<Coordinates | null>(null);
  const [locationLabel, setLocationLabel] = useState('Current location');
  const [locationAddress, setLocationAddress] = useState('');
  const [cityName, setCityName] = useState('');
  const [currentTemperatureC, setCurrentTemperatureC] = useState<number | null>(null);
  const [altitudeMeters, setAltitudeMeters] = useState<number | null>(null);
  const [altitudeAccuracyMeters, setAltitudeAccuracyMeters] = useState<number | null>(null);
  const [locationRefreshing, setLocationRefreshing] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [statuses, setStatuses] = useState<StoredState['statuses']>({});
  const [workSessions, setWorkSessions] = useState<WorkSession[]>([]);
  const [purchaseItems, setPurchaseItems] = useState<PurchaseItem[]>([]);
  const [purchaseHistory, setPurchaseHistory] = useState<PurchaseHistoryEntry[]>([]);
  const [purchaseHousehold, setPurchaseHousehold] = useState<PurchaseHousehold | null>(null);
  const [purchaseSyncStatus, setPurchaseSyncStatus] = useState<PurchaseSyncStatus>('local');
  const [purchaseSyncError, setPurchaseSyncError] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AppAuthStatus>(isSupabaseConfigured ? 'checking' : 'signed-out');
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(isSupabaseConfigured ? null : 'Cloud sign-in is not configured in this build.');
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [publishedTimetable, setPublishedTimetable] = useState<PublishedTimetable | null>(null);
  const [masjidTimesStatus, setMasjidTimesStatus] = useState<AppContextValue['masjidTimesStatus']>('calculated');
  const [prayerRefreshAt, setPrayerRefreshAt] = useState(() => new Date());
  const [prayerClock, setPrayerClock] = useState(() => new Date());
  const [insideWorkRadius, setInsideWorkRadius] = useState(false);
  const wasInsideWorkRadius = useRef(false);
  const lastPrayerRefreshSlot = useRef(prayerRefreshSlot(new Date()));
  const prayerReminderIds = useRef<string[]>([]);
  const knownPlaceCoordinates = useRef<{ name: string; address: string; latitude: number; longitude: number }[] | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((value) => {
        if (!value) return;
        const parsed = JSON.parse(value) as Partial<StoredState>;
        setStatuses(normalizeStoredPrayerStatuses(parsed.statuses ?? {}));
        setWorkSessions(parsed.workSessions ?? []);
        setPurchaseItems(parsed.purchaseItems ?? []);
        setPurchaseHistory(parsed.purchaseHistory ?? []);
        setPurchaseHousehold(parsed.purchaseHousehold ?? null);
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
    const interval = setInterval(() => setPrayerClock(new Date()), 15000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ statuses, workSessions, purchaseItems, purchaseHistory, purchaseHousehold, settings })).catch(() => {
      // Keep the current session usable if persistence temporarily fails.
    });
  }, [hydrated, purchaseHistory, purchaseHousehold, purchaseItems, settings, statuses, workSessions]);

  useEffect(() => {
    if (!hydrated || !authEmail) return;
    const assignedPlace = assignedWorkPlaceForEmail(authEmail);
    if (settings.workLocation && addressesMatch(settings.workLocation.address, assignedPlace.address)) return;
    let active = true;
    Location.geocodeAsync(assignedPlace.address)
      .then((matches) => {
        if (!active || !matches[0]) return;
        setSettings((current) => ({
          ...current,
          workLocation: {
            address: assignedPlace.address,
            verifiedAddress: `${assignedPlace.name} • ${assignedPlace.address}`,
            latitude: matches[0].latitude,
            longitude: matches[0].longitude,
          },
        }));
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [authEmail, hydrated, settings.workLocation]);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let active = true;
    supabase.auth.getSession().then(async ({ data, error }) => {
      if (!active) return;
      if (error) {
        setAuthStatus('signed-out');
        setAuthError(error.message);
        return;
      }
      const user = data.session?.user;
      if (data.session && !isAllowedAuthUser(user)) {
        await supabase.auth.signOut();
        if (!active) return;
        setAuthStatus('signed-out');
        setAuthEmail(null);
        return;
      }
      setAuthEmail(authUserLabel(user));
      setAuthStatus(data.session ? 'signed-in' : 'signed-out');
    }).catch((error: unknown) => {
      if (!active) return;
      setAuthStatus('signed-out');
      setAuthError(error instanceof Error ? error.message : 'Sign-in could not be checked.');
    });
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const user = session?.user;
      if (session && isAllowedAuthUser(user)) {
        setAuthEmail(authUserLabel(user));
        setAuthError(null);
        setAuthStatus('signed-in');
      } else if (!session) {
        setAuthEmail(null);
        setAuthStatus('signed-out');
      }
    });
    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  const ensureSupabaseSession = useCallback(async () => {
    if (!isSupabaseConfigured) throw new Error('Cloud sync is not configured.');
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    if (!sessionData.session || !isAllowedAuthUser(sessionData.session.user)) {
      throw new Error('Sign in with Apple or a verified @mriyas.com account first.');
    }
    return sessionData.session;
  }, []);

  const validateCredentials = useCallback((email: string, password: string) => {
    const normalizedEmail = email.trim().toLowerCase();
    setAuthError(null);
    if (!isAllowedLoginEmail(normalizedEmail)) {
      setAuthError('Use an email address ending in @mriyas.com.');
      return null;
    }
    if (password.length < 8) {
      setAuthError('Use a password with at least 8 characters.');
      return null;
    }
    return normalizedEmail;
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const normalizedEmail = validateCredentials(email, password);
    if (!normalizedEmail) return false;
    if (!isSupabaseConfigured) {
      setAuthError('Cloud sign-in is not configured in this build.');
      return false;
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
    if (error) {
      setAuthError(authErrorMessage(error.message));
      return false;
    }
    if (!data.session || !isAllowedLoginEmail(data.user.email)) {
      setAuthError('Sign-in could not be verified.');
      return false;
    }
    setAuthEmail(data.user.email ?? normalizedEmail);
    setAuthStatus('signed-in');
    return true;
  }, [validateCredentials]);

  const createAccount = useCallback(async (email: string, password: string) => {
    const normalizedEmail = validateCredentials(email, password);
    if (!normalizedEmail) return false;
    if (!isSupabaseConfigured) {
      setAuthError('Cloud sign-in is not configured in this build.');
      return false;
    }
    const emailRedirectTo = Platform.OS === 'web'
      ? window.location.origin
      : makeRedirectUri({ scheme: 'darulilm', path: 'auth/callback' });
    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
      options: { emailRedirectTo },
    });
    if (error) {
      setAuthError(authErrorMessage(error.message));
      return false;
    }
    if (data.session && isAllowedLoginEmail(data.user?.email)) {
      setAuthEmail(data.user?.email ?? normalizedEmail);
      setAuthStatus('signed-in');
    }
    return true;
  }, [validateCredentials]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    if (!isSupabaseConfigured) {
      setAuthError('Cloud sign-in is not configured in this build.');
      return false;
    }
    if (Platform.OS === 'web') {
      const redirectTo = window.location.origin;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          queryParams: { hd: 'mriyas.com', prompt: 'select_account' },
        },
      });
      if (error) {
        setAuthError(error.message);
        return false;
      }
      return true;
    }

    const redirectTo = makeRedirectUri({ scheme: 'darulilm', path: 'auth/callback' });
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: true,
        queryParams: { hd: 'mriyas.com', prompt: 'select_account' },
      },
    });
    if (error || !data.url) {
      setAuthError(error?.message ?? 'Google sign-in could not be started.');
      return false;
    }

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type !== 'success') return false;
    const tokens = authTokensFromUrl(result.url);
    if (tokens.error) {
      setAuthError(tokens.error);
      return false;
    }
    if (!tokens.accessToken || !tokens.refreshToken) {
      setAuthError('Google sign-in did not return a valid session.');
      return false;
    }
    const { data: sessionData, error: sessionError } = await supabase.auth.setSession({
      access_token: tokens.accessToken,
      refresh_token: tokens.refreshToken,
    });
    const signedInUser = sessionData.user;
    if (sessionError || !signedInUser || !isAllowedLoginEmail(signedInUser.email)) {
      await supabase.auth.signOut();
      setAuthError(sessionError?.message ?? 'Use a verified @mriyas.com Google account.');
      return false;
    }
    setAuthEmail(signedInUser.email ?? null);
    setAuthStatus('signed-in');
    return true;
  }, []);

  const signInWithApple = useCallback(async () => {
    setAuthError(null);
    if (Platform.OS !== 'ios' || !(await AppleAuthentication.isAvailableAsync())) {
      setAuthError('Apple sign-in is available on iPhone and iPad.');
      return false;
    }
    if (!isSupabaseConfigured) {
      setAuthError('Cloud sign-in is not configured in this build.');
      return false;
    }
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!credential.identityToken) {
        setAuthError('Apple did not return a valid identity token.');
        return false;
      }
      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'apple',
        token: credential.identityToken,
      });
      if (error || !data.user) {
        setAuthError(error?.message ?? 'Apple sign-in could not be completed.');
        return false;
      }
      const fullName = credential.fullName
        ? [credential.fullName.givenName, credential.fullName.middleName, credential.fullName.familyName].filter(Boolean).join(' ')
        : '';
      if (fullName) {
        await supabase.auth.updateUser({
          data: {
            full_name: fullName,
            given_name: credential.fullName?.givenName,
            family_name: credential.fullName?.familyName,
          },
        });
      }
      setAuthEmail(authUserLabel(data.user));
      setAuthStatus('signed-in');
      return true;
    } catch (error: unknown) {
      if ((error as { code?: string }).code !== 'ERR_REQUEST_CANCELED') {
        setAuthError(error instanceof Error ? error.message : 'Apple sign-in could not be completed.');
      }
      return false;
    }
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    setPurchaseHousehold(null);
    setPurchaseItems([]);
    setStatuses({});
    setPurchaseSyncStatus('local');
    setPurchaseSyncError(null);
    setAuthEmail(null);
    setAuthError(null);
    setAuthStatus('signed-out');
  }, []);

  const deleteAccount = useCallback(async () => {
    setAuthError(null);
    const { error } = await supabase.functions.invoke('delete-account', {
      method: 'POST',
      body: { confirmation: 'DELETE' },
    });
    if (error) {
      setAuthError(error.message);
      return false;
    }
    await supabase.auth.signOut({ scope: 'local' });
    await AsyncStorage.removeItem(STORAGE_KEY);
    setPurchaseHousehold(null);
    setPurchaseItems([]);
    setStatuses({});
    setPurchaseSyncStatus('local');
    setPurchaseSyncError(null);
    setAuthEmail(null);
    setAuthStatus('signed-out');
    return true;
  }, []);

  const loadRemotePurchaseItems = useCallback(async (householdId: string) => {
    const enhanced = await supabase
      .from('purchase_items')
      .select('id,name,halal_only,completed,best_price,best_store,price_checked_at,crawl_price,crawl_store,crawl_brand,crawl_checked_at,crawl_offers')
      .eq('household_id', householdId)
      .order('created_at', { ascending: false });
    if (!enhanced.error) {
      setPurchaseItems((enhanced.data as PurchaseItemRow[]).map(rowToPurchaseItem));
      return;
    }
    const fallback = await supabase
      .from('purchase_items')
      .select('id,name,halal_only,completed,best_price,best_store,price_checked_at')
      .eq('household_id', householdId)
      .order('created_at', { ascending: false });
    if (fallback.error) throw fallback.error;
    setPurchaseItems((fallback.data as PurchaseItemRow[]).map(rowToPurchaseItem));
  }, []);

  const loadRemotePrayerStatuses = useCallback(async (householdId: string) => {
    const { data, error } = await supabase
      .from('prayer_tracking')
      .select('prayer_date,statuses')
      .eq('household_id', householdId)
      .order('prayer_date', { ascending: false });
    if (error) throw error;
    const remoteStatuses = Object.fromEntries((data as { prayer_date: string; statuses: PrayerStatuses }[]).map((row) => [
      dayKey(dateFromDayKey(row.prayer_date)),
      row.statuses,
    ]));
    setStatuses(normalizeStoredPrayerStatuses(remoteStatuses));
  }, []);

  useEffect(() => {
    if (!hydrated || !purchaseHousehold) return;
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | undefined;
    Promise.resolve().then(async () => {
      if (active) {
        setPurchaseSyncStatus('connecting');
        setPurchaseSyncError(null);
      }
      await ensureSupabaseSession();
      await Promise.all([
        loadRemotePurchaseItems(purchaseHousehold.id),
        loadRemotePrayerStatuses(purchaseHousehold.id),
      ]);
      if (!active) return;
      channel = supabase
        .channel(`purchase-items-${purchaseHousehold.id}`)
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'purchase_items', filter: `household_id=eq.${purchaseHousehold.id}` },
          () => { void loadRemotePurchaseItems(purchaseHousehold.id); },
        )
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'prayer_tracking', filter: `household_id=eq.${purchaseHousehold.id}` },
          () => { void loadRemotePrayerStatuses(purchaseHousehold.id); },
        )
        .subscribe((status) => {
          if (active && status === 'SUBSCRIBED') setPurchaseSyncStatus('synced');
        });
    }).catch((error: unknown) => {
      if (!active) return;
      setPurchaseSyncStatus('error');
      setPurchaseSyncError(error instanceof Error ? error.message : 'Cloud sync is temporarily unavailable.');
    });
    return () => {
      active = false;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [ensureSupabaseSession, hydrated, loadRemotePrayerStatuses, loadRemotePurchaseItems, purchaseHousehold]);

  const resolveLocationDetails = useCallback(async (current: Coordinates): Promise<LocationDetails> => {
    const favorite = settings.favoritePlaces
      .map((place) => ({ ...place, distance: distanceMeters(current, place) }))
      .sort((left, right) => left.distance - right.distance)[0];
    if (favorite && favorite.distance <= favorite.radiusMeters) return {
      label: favorite.name,
      address: favorite.address,
      city: favorite.address.match(/Edmonton/i) ? 'Edmonton' : 'Current location',
    };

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
    if (nearest && nearest.distance <= 100) return {
      label: nearest.name,
      address: nearest.address,
      city: 'Edmonton',
    };

    const places = await Location.reverseGeocodeAsync(current);
    const place = places[0];
    if (!place) return {
      label: `${current.latitude.toFixed(3)}, ${current.longitude.toFixed(3)}`,
      address: '',
      city: 'Current location',
    };
    const street = [place.streetNumber, place.street ?? place.name].filter(Boolean).join(' ');
    const city = place.city ?? place.subregion ?? place.district ?? place.region ?? 'Current location';
    return {
      label: street || city,
      address: [street, place.city, place.region, place.postalCode].filter(Boolean).join(', '),
      city,
    };
  }, [settings.favoritePlaces]);

  const loadCurrentTemperature = useCallback(async (current: Coordinates) => {
    const areaLatitude = Math.round(current.latitude * 10) / 10;
    const areaLongitude = Math.round(current.longitude * 10) / 10;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${areaLatitude}&longitude=${areaLongitude}&current=temperature_2m`;
    const response = await fetch(url);
    if (!response.ok) throw new Error('Weather is temporarily unavailable.');
    const data = await response.json() as { current?: { temperature_2m?: number } };
    const temperature = data.current?.temperature_2m;
    if (typeof temperature !== 'number') throw new Error('Weather is temporarily unavailable.');
    return temperature;
  }, []);

  const loadLocation = useCallback(async () => {
    setLocationError(null);
    setLocationRefreshing(true);
    try {
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const nextCoordinates = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
      setCoordinates(nextCoordinates);
      setAltitudeMeters(position.coords.altitude ?? null);
      setAltitudeAccuracyMeters(position.coords.altitudeAccuracy ?? null);
      const [details, temperature] = await Promise.all([
        resolveLocationDetails(nextCoordinates),
        loadCurrentTemperature(nextCoordinates).catch(() => null),
      ]);
      setLocationLabel(details.label);
      setLocationAddress(details.address);
      setCityName(details.city);
      setCurrentTemperatureC(temperature);
    } catch {
      setLocationError('Location is unavailable. Check iPhone Location Services and try again.');
    } finally {
      setLocationRefreshing(false);
    }
  }, [loadCurrentTemperature, resolveLocationDetails]);

  useEffect(() => {
    Location.getForegroundPermissionsAsync().then((result) => {
      setLocationPermission(result.status);
      if (result.status === Location.PermissionStatus.GRANTED) loadLocation();
    });
  }, [loadLocation]);

  const requestLocation = useCallback(async () => {
    const existing = await Location.getForegroundPermissionsAsync();
    const result = existing.status === Location.PermissionStatus.GRANTED
      ? existing
      : await Location.requestForegroundPermissionsAsync();
    setLocationPermission(result.status);
    if (result.status === Location.PermissionStatus.GRANTED) {
      await loadLocation();
    } else {
      setLocationError('Location permission is needed for prayer times, Qibla, and named places.');
    }
  }, [loadLocation]);

  const refreshPrayerData = useCallback(async () => {
    setPrayerRefreshAt(new Date());
    await requestLocation();
  }, [requestLocation]);

  useEffect(() => {
    const refreshIfScheduled = () => {
      const currentSlot = prayerRefreshSlot(new Date());
      if (currentSlot === lastPrayerRefreshSlot.current) return;
      lastPrayerRefreshSlot.current = currentSlot;
      setPrayerRefreshAt(new Date());
    };
    const interval = setInterval(refreshIfScheduled, 60000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshIfScheduled();
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    const assignedPlace = assignedWorkPlaceForEmail(authEmail);
    const workLocation = settings.workLocation && addressesMatch(settings.workLocation.address, assignedPlace.address)
      ? settings.workLocation
      : null;
    if ((!settings.workReminders && !settings.autoWorkTracking) || !workLocation || locationPermission !== Location.PermissionStatus.GRANTED) {
      wasInsideWorkRadius.current = false;
      return;
    }

    let subscription: Location.LocationSubscription | undefined;
    if (settings.workReminders) Notifications.requestPermissionsAsync().catch(() => undefined);
    Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, distanceInterval: 20 },
      async (position) => {
        const current = { latitude: position.coords.latitude, longitude: position.coords.longitude };
        const distance = distanceMeters(current, workLocation);
        const previouslyInside = wasInsideWorkRadius.current;
        const inside = previouslyInside
          ? distance <= settings.workRadiusMeters + 30
          : distance <= settings.workRadiusMeters;
        setInsideWorkRadius(inside);
        wasInsideWorkRadius.current = inside;
        if (settings.autoWorkTracking) {
          setWorkSessions((currentSessions) => {
            const activeIndex = currentSessions.findIndex((session) => !session.clockOut);
            if (inside && activeIndex < 0) {
              return [{ id: `${Date.now()}`, clockIn: new Date().toISOString() }, ...currentSessions];
            }
            if (!inside && activeIndex >= 0) {
              return currentSessions.map((session, index) =>
                index === activeIndex ? { ...session, clockOut: new Date().toISOString() } : session,
              );
            }
            return currentSessions;
          });
        }
        if (settings.workReminders && inside && !previouslyInside) {
          if (settings.vibrate) Vibration.vibrate([0, 300, 150, 300]);
          await Notifications.scheduleNotificationAsync({
            content: {
              title: 'You arrived at work',
              body: settings.autoWorkTracking
                ? 'Your work shift has started automatically.'
                : `You are within ${settings.workRadiusMeters} m of ${workLocation.verifiedAddress}.`,
              sound: settings.sound ? 'default' : undefined,
            },
            trigger: null,
          }).catch(() => undefined);
        }
        if (settings.workReminders && !inside && previouslyInside) {
          if (settings.vibrate) Vibration.vibrate(300);
          await Notifications.scheduleNotificationAsync({
            content: {
              title: 'You left work',
              body: settings.autoWorkTracking
                ? 'Your work shift has ended automatically.'
                : `You are outside the ${settings.workRadiusMeters} m work zone.`,
              sound: settings.sound ? 'default' : undefined,
            },
            trigger: null,
          }).catch(() => undefined);
        }
      },
    ).then((value) => { subscription = value; }).catch(() => undefined);

    return () => subscription?.remove();
  }, [authEmail, locationPermission, settings.autoWorkTracking, settings.sound, settings.vibrate, settings.workLocation, settings.workRadiusMeters, settings.workReminders]);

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
      ? calculatePrayerTimes(prayerCoordinates.latitude, prayerCoordinates.longitude, settings, prayerRefreshAt)
      : [],
    [prayerCoordinates, prayerRefreshAt, settings],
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
  }, [prayerRefreshAt, settings.prayerSource, settings.selectedMasjid]);

  const prayerTimes = useMemo(
    () => applyPublishedTimetable(
      calculatedPrayerTimes,
      publishedTimetable,
      settings.prayerSource === 'NearestMasjid' ? settings.selectedMasjid : undefined,
    ),
    [calculatedPrayerTimes, publishedTimetable, settings.prayerSource, settings.selectedMasjid],
  );

  const effectiveMasjidTimesStatus = settings.prayerSource === 'NearestMasjid' && settings.selectedMasjid?.timetableSource
    ? masjidTimesStatus
    : 'calculated';

  const upcomingPrayers = useMemo(
    () => prayerCoordinates
      ? getUpcomingPrayerItems(prayerTimes, prayerCoordinates.latitude, prayerCoordinates.longitude, settings, prayerClock)
      : [],
    [prayerClock, prayerCoordinates, prayerTimes, settings],
  );

  const nextPrayer = useMemo(
    () => prayerCoordinates
      ? getNextPrayer(prayerTimes, prayerCoordinates.latitude, prayerCoordinates.longitude, settings)
      : undefined,
    [prayerCoordinates, prayerTimes, settings],
  );

  useEffect(() => {
    let active = true;
    const scheduleReminders = async () => {
      const existing = await Notifications.getAllScheduledNotificationsAsync().catch(() => []);
      const existingPrayerIds = existing.filter((request) => request.content.data?.kind === 'prayer-reminder').map((request) => request.identifier);
      const idsToCancel = [...new Set([...prayerReminderIds.current, ...existingPrayerIds])];
      await Promise.all(idsToCancel.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined)));
      prayerReminderIds.current = [];
      if (!prayerCoordinates || settings.prayerReminderMinutes <= 0) return;
      const permission = await Notifications.requestPermissionsAsync();
      if (!permission.granted || !active) return;
      const candidates = Array.from({ length: 7 }, (_, dayOffset) => {
        if (dayOffset === 0) return prayerTimes;
        const date = new Date();
        date.setDate(date.getDate() + dayOffset);
        return calculatePrayerTimes(prayerCoordinates.latitude, prayerCoordinates.longitude, settings, date);
      }).flat()
        .filter((item) => item.name !== 'Sunrise')
        .sort((left, right) => left.date.getTime() - right.date.getTime());
      const now = Date.now();
      const intervalLabel = settings.prayerReminderMinutes >= 60 && settings.prayerReminderMinutes % 60 === 0
        ? `${settings.prayerReminderMinutes / 60} hour${settings.prayerReminderMinutes === 60 ? '' : 's'}`
        : `${settings.prayerReminderMinutes} minutes`;
      const ids: string[] = [];
      for (const item of candidates) {
        const reminderAt = new Date(item.date.getTime() - settings.prayerReminderMinutes * 60000);
        if (reminderAt.getTime() <= now) continue;
        const prayerName = item.name === 'Dhuhr' && item.date.getDay() === 5 ? 'Jumuah' : item.name;
        const id = await Notifications.scheduleNotificationAsync({
          content: {
            title: `${prayerName} in ${intervalLabel}`,
            body: `${prayerName} is at ${formatTime(item.date)}.`,
            sound: 'default',
            data: { kind: 'prayer-reminder', prayer: prayerName },
          },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminderAt },
        }).catch(() => null);
        if (id) ids.push(id);
      }
      if (active) prayerReminderIds.current = ids;
      else await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined)));
    };
    void scheduleReminders();
    return () => { active = false; };
  }, [prayerCoordinates, prayerTimes, settings]);

  const getPrayerStatuses = useCallback((date: Date) => statuses[dayKey(date)] ?? {}, [statuses]);

  const getRecentMissedPrayerDays = useCallback((limit = 5) => Object.entries(statuses)
    .map(([date, prayerValues]) => ({
      date: dateFromDayKey(date),
      prayers: Object.entries(prayerValues)
        .filter(([, status]) => status === 'Missed')
        .map(([prayer]) => prayer as TrackablePrayer),
    }))
    .filter((entry) => entry.prayers.length > 0)
    .sort((left, right) => right.date.getTime() - left.date.getTime())
    .slice(0, limit), [statuses]);

  const savePrayerStatuses = useCallback(async (date: Date, values: PrayerStatuses) => {
    setStatuses((current) => ({ ...current, [dayKey(date)]: values }));
    if (!purchaseHousehold) return true;
    setPurchaseSyncStatus('syncing');
    setPurchaseSyncError(null);
    const { error } = await supabase.from('prayer_tracking').upsert({
      household_id: purchaseHousehold.id,
      prayer_date: databaseDayKey(date),
      statuses: values,
    }, { onConflict: 'household_id,prayer_date' });
    if (error) {
      setPurchaseSyncStatus('error');
      setPurchaseSyncError(error.message);
      return false;
    }
    setPurchaseSyncStatus('synced');
    return true;
  }, [purchaseHousehold]);

  const toggleWorkSession = useCallback(() => {
    setWorkSessions((current) => {
      const activeIndex = current.findIndex((session) => !session.clockOut);
      if (activeIndex >= 0) {
        return current.map((session, index) =>
          index === activeIndex ? { ...session, clockOut: new Date().toISOString() } : session,
        );
      }
      if (!insideWorkRadius) return current;
      return [{ id: `${Date.now()}`, clockIn: new Date().toISOString() }, ...current];
    });
  }, [insideWorkRadius]);

  const updateWorkSession = useCallback((id: string, clockIn: string, clockOut: string) => {
    setWorkSessions((current) => current.map((session) => session.id === id ? { ...session, clockIn, clockOut } : session));
  }, []);

  const deleteWorkSession = useCallback((id: string) => {
    setWorkSessions((current) => current.filter((session) => session.id !== id));
  }, []);

  const addPurchaseItem = useCallback((name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (purchaseHousehold) {
      void Promise.resolve().then(async () => {
        setPurchaseSyncStatus('syncing');
        setPurchaseSyncError(null);
        const { error } = await supabase.from('purchase_items').insert({
          household_id: purchaseHousehold.id,
          name: trimmed,
          halal_only: needsHalalOnly(trimmed),
        });
        if (error) throw error;
        await loadRemotePurchaseItems(purchaseHousehold.id);
        setPurchaseSyncStatus('synced');
      }).catch((error: unknown) => {
        setPurchaseSyncStatus('error');
        setPurchaseSyncError(error instanceof Error ? error.message : 'The item could not be synced.');
      });
      return;
    }
    setPurchaseItems((current) => [{
      id: `${Date.now()}`,
      name: trimmed,
      halalOnly: needsHalalOnly(trimmed),
      completed: false,
    }, ...current]);
  }, [loadRemotePurchaseItems, purchaseHousehold]);

  const togglePurchaseItem = useCallback((id: string) => {
    if (purchaseHousehold) {
      const item = purchaseItems.find((candidate) => candidate.id === id);
      if (!item) return;
      void Promise.resolve().then(async () => {
        setPurchaseSyncStatus('syncing');
        setPurchaseSyncError(null);
        const { error } = await supabase.from('purchase_items').update({ completed: !item.completed }).eq('id', id);
        if (error) throw error;
        await loadRemotePurchaseItems(purchaseHousehold.id);
        setPurchaseSyncStatus('synced');
      }).catch((error: unknown) => {
        setPurchaseSyncStatus('error');
        setPurchaseSyncError(error instanceof Error ? error.message : 'The item could not be updated.');
      });
      return;
    }
    setPurchaseItems((current) => current.map((item) => item.id === id ? { ...item, completed: !item.completed } : item));
  }, [loadRemotePurchaseItems, purchaseHousehold, purchaseItems]);

  const removePurchaseItem = useCallback((id: string) => {
    if (purchaseHousehold) {
      void Promise.resolve().then(async () => {
        setPurchaseSyncStatus('syncing');
        setPurchaseSyncError(null);
        const { error } = await supabase.from('purchase_items').delete().eq('id', id);
        if (error) throw error;
        await loadRemotePurchaseItems(purchaseHousehold.id);
        setPurchaseSyncStatus('synced');
      }).catch((error: unknown) => {
        setPurchaseSyncStatus('error');
        setPurchaseSyncError(error instanceof Error ? error.message : 'The item could not be removed.');
      });
      return;
    }
    setPurchaseItems((current) => current.filter((item) => item.id !== id));
  }, [loadRemotePurchaseItems, purchaseHousehold]);

  const savePurchasePrice = useCallback((id: string, price: string, store: string) => {
    const item = purchaseItems.find((candidate) => candidate.id === id);
    const trimmedPrice = price.trim();
    const trimmedStore = store.trim();
    if (item && trimmedPrice && trimmedStore) {
      const historyEntry: PurchaseHistoryEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: item.name,
        store: trimmedStore,
        price: trimmedPrice,
        checkedAt: new Date().toISOString(),
      };
      setPurchaseHistory((current) => [historyEntry, ...current].slice(0, 250));
    }
    if (purchaseHousehold) {
      void Promise.resolve().then(async () => {
        setPurchaseSyncStatus('syncing');
        setPurchaseSyncError(null);
        const { error } = await supabase.from('purchase_items').update({
          best_price: trimmedPrice || null,
          best_store: trimmedStore || null,
          price_checked_at: trimmedPrice && trimmedStore ? new Date().toISOString() : null,
        }).eq('id', id);
        if (error) throw error;
        await loadRemotePurchaseItems(purchaseHousehold.id);
        setPurchaseSyncStatus('synced');
      }).catch((error: unknown) => {
        setPurchaseSyncStatus('error');
        setPurchaseSyncError(error instanceof Error ? error.message : 'The price could not be synced.');
      });
      return;
    }
    setPurchaseItems((current) => current.map((item) => item.id === id ? {
      ...item,
      bestPrice: price.trim() || undefined,
      bestStore: store.trim() || undefined,
      priceCheckedAt: new Date().toISOString(),
    } : item));
  }, [loadRemotePurchaseItems, purchaseHousehold, purchaseItems]);

  const createPurchaseHousehold = useCallback(async () => {
    setPurchaseSyncStatus('connecting');
    setPurchaseSyncError(null);
    try {
      await ensureSupabaseSession();
      const { data, error } = await supabase.rpc('create_purchase_household');
      if (error) throw error;
      const result = (data as { household_id: string; family_code: string }[] | null)?.[0];
      if (!result) throw new Error('The family list could not be created.');
      if (purchaseItems.length) {
        const { error: migrationError } = await supabase.from('purchase_items').insert(purchaseItems.map((item) => ({
          household_id: result.household_id,
          name: item.name,
          halal_only: item.halalOnly,
          completed: item.completed,
          best_price: item.bestPrice ?? null,
          best_store: item.bestStore ?? null,
          price_checked_at: item.priceCheckedAt ?? null,
        })));
        if (migrationError) throw migrationError;
      }
      const trackedDays = Object.entries(statuses);
      if (trackedDays.length) {
        const { error: trackingMigrationError } = await supabase.from('prayer_tracking').upsert(trackedDays.map(([date, prayerStatuses]) => ({
          household_id: result.household_id,
          prayer_date: databaseDayKey(dateFromDayKey(date)),
          statuses: prayerStatuses,
        })), { onConflict: 'household_id,prayer_date' });
        if (trackingMigrationError) throw trackingMigrationError;
      }
      const household = { id: result.household_id, code: result.family_code };
      setPurchaseHousehold(household);
      await Promise.all([
        loadRemotePurchaseItems(household.id),
        loadRemotePrayerStatuses(household.id),
      ]);
      setPurchaseSyncStatus('synced');
      return household.code;
    } catch (error) {
      setPurchaseSyncStatus('error');
      setPurchaseSyncError(error instanceof Error ? error.message : 'The shared family list could not be created.');
      return null;
    }
  }, [ensureSupabaseSession, loadRemotePrayerStatuses, loadRemotePurchaseItems, purchaseItems, statuses]);

  const joinPurchaseHousehold = useCallback(async (code: string) => {
    const normalizedCode = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!normalizedCode) return false;
    setPurchaseSyncStatus('connecting');
    setPurchaseSyncError(null);
    try {
      await ensureSupabaseSession();
      const { data, error } = await supabase.rpc('join_purchase_household', { input_family_code: normalizedCode });
      if (error) throw error;
      const result = (data as { household_id: string; family_code: string }[] | null)?.[0];
      if (!result) throw new Error('That family code was not found.');
      const household = { id: result.household_id, code: result.family_code };
      setPurchaseHousehold(household);
      await Promise.all([
        loadRemotePurchaseItems(household.id),
        loadRemotePrayerStatuses(household.id),
      ]);
      setPurchaseSyncStatus('synced');
      return true;
    } catch (error) {
      setPurchaseSyncStatus('error');
      setPurchaseSyncError(error instanceof Error ? error.message : 'The family list could not be joined.');
      return false;
    }
  }, [ensureSupabaseSession, loadRemotePrayerStatuses, loadRemotePurchaseItems]);

  const updateSettings = useCallback((values: Partial<AppSettings>) => {
    setSettings((current) => ({ ...current, ...values }));
  }, []);

  const value = useMemo<AppContextValue>(() => ({
    hydrated,
    locationPermission,
    coordinates,
    locationLabel,
    locationAddress,
    cityName,
    currentTemperatureC,
    altitudeMeters,
    altitudeAccuracyMeters,
    locationRefreshing,
    locationError,
    prayerTimes,
    nextPrayer,
    upcomingPrayers,
    masjidJumuahTimes: effectiveMasjidTimesStatus === 'live' ? publishedTimetable?.jumuahTimes ?? [] : [],
    masjidTimesStatus: effectiveMasjidTimesStatus,
    workSessions,
    purchaseItems,
    purchaseHistory,
    purchaseHousehold,
    purchaseSyncStatus,
    purchaseSyncError,
    authStatus,
    authEmail,
    authError,
    activeSession: workSessions.find((session) => !session.clockOut),
    settings,
    insideWorkRadius,
    requestLocation,
    refreshPrayerData,
    getPrayerStatuses,
    getRecentMissedPrayerDays,
    savePrayerStatuses,
    toggleWorkSession,
    updateWorkSession,
    deleteWorkSession,
    addPurchaseItem,
    togglePurchaseItem,
    removePurchaseItem,
    savePurchasePrice,
    createPurchaseHousehold,
    joinPurchaseHousehold,
    signIn,
    createAccount,
    signInWithApple,
    signInWithGoogle,
    signOut,
    deleteAccount,
    updateSettings,
  }), [
    hydrated,
    locationPermission,
    coordinates,
    locationLabel,
    locationAddress,
    cityName,
    currentTemperatureC,
    altitudeMeters,
    altitudeAccuracyMeters,
    locationRefreshing,
    locationError,
    prayerTimes,
    nextPrayer,
    upcomingPrayers,
    publishedTimetable,
    effectiveMasjidTimesStatus,
    workSessions,
    purchaseItems,
    purchaseHistory,
    purchaseHousehold,
    purchaseSyncStatus,
    purchaseSyncError,
    authStatus,
    authEmail,
    authError,
    settings,
    insideWorkRadius,
    requestLocation,
    refreshPrayerData,
    getPrayerStatuses,
    getRecentMissedPrayerDays,
    savePrayerStatuses,
    toggleWorkSession,
    updateWorkSession,
    deleteWorkSession,
    addPurchaseItem,
    togglePurchaseItem,
    removePurchaseItem,
    savePurchasePrice,
    createPurchaseHousehold,
    joinPurchaseHousehold,
    signIn,
    createAccount,
    signInWithApple,
    signInWithGoogle,
    signOut,
    deleteAccount,
    updateSettings,
  ]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp must be used within AppProvider');
  return value;
}
