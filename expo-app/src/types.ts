export type PrayerName = 'Fajr' | 'Sunrise' | 'Dhuhr' | 'Jumuah' | 'Asr' | 'Maghrib' | 'Isha';
export type TrackablePrayer = Exclude<PrayerName, 'Sunrise'>;
export type PrayerStatus = 'On time' | 'Late' | 'Missed';
export type MadhabSetting = 'Shafi' | 'Hanafi';
export type CalculationMethodSetting = 'NorthAmerica';
export type PrayerSourceSetting = 'ISNA' | 'NearestMasjid';
export type AdhanPrayerName = 'Fajr' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';
export type AdhanSoundSetting = 'FajrAdhan' | 'NasserAlQatami' | 'iPhoneDefault' | 'iPhoneRingtone' | 'Silent';
export type PrayerAdhanSetting = { enabled: boolean; sound: AdhanSoundSetting };

export type PrayerTimeItem = { name: PrayerName; date: Date; jamaatDate?: Date };
export type WorkSession = { id: string; clockIn: string; clockOut?: string };
export type PurchasePriceOffer = { store: string; price: string; brand?: string };
export type PurchaseHistoryEntry = { id: string; name: string; store: string; price: string; brand?: string; checkedAt: string };
export type FavoritePlace = { id: string; name: string; address: string; latitude: number; longitude: number; radiusMeters: number };
export type PurchaseItem = {
  id: string;
  name: string;
  halalOnly: boolean;
  completed: boolean;
  bestPrice?: string;
  bestStore?: string;
  priceCheckedAt?: string;
  crawlPrice?: string;
  crawlStore?: string;
  crawlBrand?: string;
  crawlCheckedAt?: string;
  crawlOffers?: PurchasePriceOffer[];
};
export type WorkLocation = {
  address: string;
  verifiedAddress: string;
  latitude: number;
  longitude: number;
};
export type MasjidLocation = {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  distanceMeters: number;
  timetableSource?: 'JRJ' | 'Assiddiq';
  website?: string;
  publishedAsrMethod?: 'Hanafi' | 'Compatible';
};

export type AppSettings = {
  madhab: MadhabSetting;
  calculationMethod: CalculationMethodSetting;
  prayerSource: PrayerSourceSetting;
  selectedMasjid: MasjidLocation | null;
  jumuahTimes: number[];
  prayerAdhans: Record<AdhanPrayerName, PrayerAdhanSetting>;
  prayerReminderMinutes: number;
  workReminders: boolean;
  autoWorkTracking: boolean;
  sound: boolean;
  vibrate: boolean;
  temperatureUnit: '°F' | '°C';
  workStartMinutes: number;
  workEndMinutes: number;
  remindBeforeMinutes: number;
  workRadiusMeters: number;
  workLocation: WorkLocation | null;
  favoritePlaces: FavoritePlace[];
};
