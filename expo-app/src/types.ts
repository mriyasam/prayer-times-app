export type PrayerName = 'Fajr' | 'Sunrise' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';
export type TrackablePrayer = Exclude<PrayerName, 'Sunrise'>;
export type PrayerStatus = 'Done' | 'Late' | 'Missed';
export type MadhabSetting = 'Shafi' | 'Hanafi';

export type PrayerTimeItem = { name: PrayerName; date: Date };
export type WorkSession = { id: string; clockIn: string; clockOut?: string };

export type AppSettings = {
  madhab: MadhabSetting;
  adhanAlerts: boolean;
  workReminders: boolean;
  sound: boolean;
  vibrate: boolean;
  temperatureUnit: '°F' | '°C';
  workStartMinutes: number;
  workEndMinutes: number;
  remindBeforeMinutes: number;
};
