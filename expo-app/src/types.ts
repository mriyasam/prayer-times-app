export type PrayerName = 'Fajr' | 'Sunrise' | 'Dhuhr' | 'Jumuah' | 'Asr' | 'Maghrib' | 'Isha';
export type TrackablePrayer = Exclude<PrayerName, 'Sunrise'>;
export type PrayerStatus = 'Done' | 'Late' | 'Missed';
export type MadhabSetting = 'Shafi' | 'Hanafi';
export type CalculationMethodSetting = 'NorthAmerica' | 'MuslimWorldLeague' | 'UmmAlQura' | 'Egyptian' | 'Karachi';

export type PrayerTimeItem = { name: PrayerName; date: Date };
export type WorkSession = { id: string; clockIn: string; clockOut?: string };
export type WorkLocation = {
  address: string;
  verifiedAddress: string;
  latitude: number;
  longitude: number;
};

export type AppSettings = {
  madhab: MadhabSetting;
  calculationMethod: CalculationMethodSetting;
  jumuahTimes: number[];
  adhanAlerts: boolean;
  workReminders: boolean;
  sound: boolean;
  vibrate: boolean;
  temperatureUnit: '°F' | '°C';
  workStartMinutes: number;
  workEndMinutes: number;
  remindBeforeMinutes: number;
  workRadiusMeters: number;
  workLocation: WorkLocation | null;
};
