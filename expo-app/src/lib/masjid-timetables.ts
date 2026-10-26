import type { MasjidLocation, PrayerName, PrayerTimeItem } from '@/types';

type PublishedPrayer = { date: Date; jamaatDate?: Date };
export type PublishedTimetable = {
  prayers: Partial<Record<PrayerName, PublishedPrayer>>;
  jumuahTimes: number[];
};

function clockDate(value: string, date: Date) {
  const match = value.trim().match(/^(\d{1,2}):(\d{2})\s*(am|pm)$/i);
  if (!match) return undefined;
  let hour = Number(match[1]) % 12;
  if (match[3].toLowerCase() === 'pm') hour += 12;
  const result = new Date(date);
  result.setHours(hour, Number(match[2]), 0, 0);
  return result;
}

function minutesFromClock(value: string) {
  const date = clockDate(value, new Date());
  return date ? date.getHours() * 60 + date.getMinutes() : undefined;
}

function decodeText(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(?:nbsp|#160);/gi, ' ')
    .replace(/&(?:apos|#x27|#39);/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseTextPrayer(text: string, label: string, date: Date) {
  const match = text.match(new RegExp(`${label}\\s+(\\d{1,2}:\\d{2}\\s*(?:am|pm))(?:\\s+(\\d{1,2}:\\d{2}\\s*(?:am|pm)))?`, 'i'));
  if (!match) return undefined;
  const begins = clockDate(match[1], date);
  if (!begins) return undefined;
  const jamaat = match[2] ? clockDate(match[2], date) : undefined;
  return { date: begins, jamaatDate: jamaat };
}

function parseAssiddiq(html: string, date: Date): PublishedTimetable {
  const start = html.indexOf('Prayer Times</h3>');
  const end = html.indexOf('Upcoming Events', Math.max(0, start));
  const text = decodeText(html.slice(Math.max(0, start), end > start ? end : undefined));
  const prayers: PublishedTimetable['prayers'] = {
    Fajr: parseTextPrayer(text, 'Fajr', date),
    Dhuhr: parseTextPrayer(text, 'Dhuhr', date),
    Asr: parseTextPrayer(text, 'Asr', date),
    Maghrib: parseTextPrayer(text, 'Maghrib', date),
    Isha: parseTextPrayer(text, 'Isha', date),
  };
  const friday = text.match(/Jumu['’]ah(?:\s*\(Friday Prayer\))?\s*1st\s*(\d{1,2}:\d{2}\s*(?:am|pm))\s*2nd\s*(\d{1,2}:\d{2}\s*(?:am|pm))/i);
  return {
    prayers,
    jumuahTimes: friday ? [minutesFromClock(friday[1]), minutesFromClock(friday[2])].filter((value): value is number => value !== undefined) : [],
  };
}

function parseJrjRow(html: string, label: string, date: Date) {
  const match = html.match(new RegExp(`<th[^>]*class=["'][^"']*prayerName[^"']*["'][^>]*>\\s*${label}\\s*<\\/th>\\s*<td[^>]*>\\s*([^<]+)\\s*<\\/td>(?:\\s*<td[^>]*>\\s*([^<]+)\\s*<\\/td>)?`, 'i'));
  if (!match) return undefined;
  const begins = clockDate(match[1], date);
  if (!begins) return undefined;
  return { date: begins, jamaatDate: match[2] ? clockDate(match[2], date) : undefined };
}

function parseJrj(html: string, date: Date): PublishedTimetable {
  const start = html.indexOf('<table class="dptTimetable');
  const end = html.indexOf('</table>', Math.max(0, start));
  const table = html.slice(Math.max(0, start), end > start ? end : undefined);
  const pageText = decodeText(html);
  const friday = pageText.match(/First Jamaat:\s*(\d{1,2}:\d{2}\s*(?:am|pm))\s*Second Jamaat:\s*(\d{1,2}:\d{2}\s*(?:am|pm))/i);
  return {
    prayers: {
      Fajr: parseJrjRow(table, 'Fajr', date),
      Sunrise: parseJrjRow(table, 'Sunrise', date),
      Dhuhr: parseJrjRow(table, 'Zuhr', date),
      Asr: parseJrjRow(table, 'Asr', date),
      Maghrib: parseJrjRow(table, 'Maghrib', date),
      Isha: parseJrjRow(table, 'Isha', date),
    },
    jumuahTimes: friday ? [minutesFromClock(friday[1]), minutesFromClock(friday[2])].filter((value): value is number => value !== undefined) : [],
  };
}

export function parsePublishedTimetable(
  source: NonNullable<MasjidLocation['timetableSource']>,
  html: string,
  date = new Date(),
) {
  return source === 'JRJ' ? parseJrj(html, date) : parseAssiddiq(html, date);
}

export async function fetchMasjidTimetable(masjid: MasjidLocation, date = new Date()): Promise<PublishedTimetable | null> {
  if (!masjid.website || !masjid.timetableSource) return null;
  const response = await fetch(masjid.website);
  if (!response.ok) throw new Error('The masjid timetable could not be reached.');
  const html = await response.text();
  const timetable = parsePublishedTimetable(masjid.timetableSource, html, date);
  if (!timetable.prayers.Fajr || !timetable.prayers.Dhuhr || !timetable.prayers.Maghrib || !timetable.prayers.Isha) {
    throw new Error('The masjid timetable format has changed.');
  }
  return timetable;
}

export function applyPublishedTimetable(
  calculated: PrayerTimeItem[],
  published: PublishedTimetable | null,
  masjid?: MasjidLocation | null,
) {
  if (!published || !masjid?.timetableSource) return calculated;
  return calculated.map((prayer) => {
    if (masjid.publishedAsrMethod === 'Hanafi' && prayer.name === 'Asr') return prayer;
    const replacement = published.prayers[prayer.name];
    return replacement ? { name: prayer.name, ...replacement } : prayer;
  });
}
