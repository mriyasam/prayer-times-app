import { CalculationMethod, Coordinates, Madhab, PrayerTimes, Qibla } from 'adhan';

import { AppSettings, CalculationMethodSetting, PrayerName, PrayerTimeItem } from '@/types';

export const calculationMethodLabels: Record<CalculationMethodSetting, string> = {
  NorthAmerica: 'ISNA',
};

function calculationParameters(_method: CalculationMethodSetting) {
  return CalculationMethod.NorthAmerica();
}

export function calculatePrayerTimes(
  latitude: number,
  longitude: number,
  settings: AppSettings,
  date = new Date(),
): PrayerTimeItem[] {
  const parameters = calculationParameters(settings.calculationMethod);
  parameters.madhab = settings.madhab === 'Hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  const times = new PrayerTimes(new Coordinates(latitude, longitude), date, parameters);
  const values: [PrayerName, Date][] = [
    ['Fajr', times.fajr],
    ['Sunrise', times.sunrise],
    ['Dhuhr', times.dhuhr],
    ['Asr', times.asr],
    ['Maghrib', times.maghrib],
    ['Isha', times.isha],
  ];
  return values.map(([name, prayerDate]) => ({ name, date: prayerDate }));
}

export function calculateQibla(latitude: number, longitude: number): number {
  return Qibla(new Coordinates(latitude, longitude));
}

export function getNextPrayer(
  today: PrayerTimeItem[],
  latitude: number,
  longitude: number,
  settings: AppSettings,
  now = new Date(),
): PrayerTimeItem | undefined {
  const upcoming = today.find((item) => item.name !== 'Sunrise' && item.date > now);
  if (upcoming) return upcoming;
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  return calculatePrayerTimes(latitude, longitude, settings, tomorrow).find((item) => item.name === 'Fajr');
}

export function getUpcomingPrayerItems(
  today: PrayerTimeItem[],
  latitude: number,
  longitude: number,
  settings: AppSettings,
  now = new Date(),
): PrayerTimeItem[] {
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const candidates = [...today, ...calculatePrayerTimes(latitude, longitude, settings, tomorrow)]
    .sort((left, right) => left.date.getTime() - right.date.getTime());
  const first = candidates.find((item) => item.name !== 'Sunrise' && item.date > now);
  if (!first) return [];
  const second = first.name === 'Fajr'
    ? candidates.find((item) => item.name === 'Sunrise' && item.date > first.date)
    : candidates.find((item) => item.name !== 'Sunrise' && item.date > first.date);
  return second ? [first, second] : [first];
}

export function formatTime(date: Date): string {
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', hour12: true }).format(date);
}

export function dayKey(date = new Date()): string {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}
