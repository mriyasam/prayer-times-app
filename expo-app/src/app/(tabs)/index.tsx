import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, EmptyLocation, Screen, SectionLabel } from '@/components/primitives';
import { useApp } from '@/context/app-provider';
import { findNearbyMasjids } from '@/lib/nearby-masjids';
import { formatTime, getUpcomingPrayerItems } from '@/lib/prayer-times';
import { colors, spacing } from '@/theme';
import { MasjidLocation } from '@/types';

function clockText(minutes: number) {
  const hour = Math.floor(minutes / 60);
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`;
}

function formatHijriDate(date: Date) {
  try {
    return new Intl.DateTimeFormat('en-CA-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-CA-u-ca-islamic', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  }
}

function formatTemperature(celsius: number | null, unit: '°F' | '°C') {
  if (celsius === null) return '—';
  const value = unit === '°C' ? celsius : celsius * 9 / 5 + 32;
  return `${Math.round(value)}${unit}`;
}

function countdownText(target: Date | undefined, now: Date) {
  if (!target) return '—';
  const totalSeconds = Math.max(0, Math.ceil((target.getTime() - now.getTime()) / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export default function PrayerScreen() {
  const {
    cityName,
    coordinates,
    currentTemperatureC,
    locationAddress,
    locationLabel,
    locationError,
    locationRefreshing,
    masjidJumuahTimes,
    masjidTimesStatus,
    prayerTimes,
    refreshPrayerData,
    settings,
    upcomingPrayers,
    updateSettings,
  } = useApp();
  const [nearbyMasjids, setNearbyMasjids] = useState<MasjidLocation[]>(settings.selectedMasjid ? [settings.selectedMasjid] : []);
  const [masjidPickerExpanded, setMasjidPickerExpanded] = useState(!settings.selectedMasjid);
  const [masjidLoading, setMasjidLoading] = useState(false);
  const [masjidError, setMasjidError] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const friday = new Date().getDay() === 5;
  const today = new Date();
  const gregorianDate = today.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const hijriDate = formatHijriDate(today);
  const jumuahTimes = masjidJumuahTimes.length ? masjidJumuahTimes : settings.jumuahTimes;
  const prayerCoordinates = settings.prayerSource === 'NearestMasjid' && settings.selectedMasjid
    ? settings.selectedMasjid
    : coordinates;
  const liveUpcomingPrayers = prayerCoordinates
    ? getUpcomingPrayerItems(prayerTimes, prayerCoordinates.latitude, prayerCoordinates.longitude, settings, now)
    : upcomingPrayers;
  const liveNextPrayer = liveUpcomingPrayers[0];

  const loadNearbyMasjids = useCallback(async (autoSelect: boolean) => {
    if (!coordinates) return;
    setMasjidLoading(true);
    setMasjidError(null);
    const results = await findNearbyMasjids(coordinates).catch(() => []);
    setNearbyMasjids(results);
    if (results.length && autoSelect) {
      updateSettings({ prayerSource: 'NearestMasjid', selectedMasjid: results[0] });
      setMasjidPickerExpanded(false);
    } else {
      if (!results.length) setMasjidError('Nearby masjids could not be resolved. Refresh your location and try again.');
    }
    setMasjidLoading(false);
  }, [coordinates, updateSettings]);

  useEffect(() => {
    if (settings.prayerSource === 'NearestMasjid' && coordinates) {
      void Promise.resolve().then(() => loadNearbyMasjids(true));
    }
  }, [coordinates, loadNearbyMasjids, settings.prayerSource]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const selectMasjid = (masjid: MasjidLocation) => {
    updateSettings({ prayerSource: 'NearestMasjid', selectedMasjid: masjid });
    setMasjidPickerExpanded(false);
  };

  const toggleMasjidPicker = () => {
    if (settings.prayerSource !== 'NearestMasjid') {
      setMasjidPickerExpanded(true);
      updateSettings({ prayerSource: 'NearestMasjid' });
      return;
    }
    const expanding = !masjidPickerExpanded;
    setMasjidPickerExpanded(expanding);
    if (expanding && !nearbyMasjids.length) void loadNearbyMasjids(false);
  };

  return (
    <Screen title="Prayer Times" showPrayerStrip={false}>
      {!coordinates ? (
        <>
          <Pressable onPress={() => router.push('/prayer-tracking')} style={({ pressed }) => [styles.trackingButton, styles.trackingButtonWide, pressed && styles.pressed]}>
            <View><Text style={styles.trackingTitle}>Prayer Tracking</Text><Text style={styles.trackingSubtitle}>Record your prayer</Text></View>
            <Text style={styles.trackingArrow}>›</Text>
          </Pressable>
          <EmptyLocation purpose="For accurate prayer times and Qibla direction." error={locationError} onPress={refreshPrayerData} />
        </>
      ) : (
        <>
          <View style={styles.topUtilityRow}>
            <Pressable onPress={() => router.push('/prayer-tracking')} style={({ pressed }) => [styles.trackingButton, pressed && styles.pressed]}>
              <View style={styles.trackingCopy}><Text numberOfLines={1} style={styles.trackingTitle}>Prayer Tracking</Text><Text style={styles.trackingSubtitle}>Record your prayer</Text></View>
              <Text style={styles.trackingArrow}>›</Text>
            </Pressable>
            <View style={styles.locationBar}>
              <View style={styles.locationCopy}>
                <Text numberOfLines={1} style={styles.locationLabel}>⌖  {locationLabel}</Text>
                {locationAddress ? <Text style={styles.locationAddress}>{locationAddress}</Text> : cityName && cityName !== locationLabel ? <Text style={styles.locationCity}>{cityName}</Text> : null}
              </View>
              <Pressable disabled={locationRefreshing} onPress={() => { void refreshPrayerData(); }} hitSlop={8} style={({ pressed }) => [styles.refreshButton, pressed && styles.pressed, locationRefreshing && styles.refreshDisabled]}>
                <Text style={styles.refreshText}>{locationRefreshing ? '…' : '↻'}</Text>
              </Pressable>
            </View>
          </View>
          <SectionLabel>PRAYER TIME SOURCE</SectionLabel>
          <View style={styles.sourceCompactRow}>
            <View style={styles.methodRow}>
              <Pressable onPress={() => updateSettings({ prayerSource: 'ISNA' })} style={[styles.method, settings.prayerSource === 'ISNA' && styles.methodSelected]}>
                <Text style={[styles.methodText, settings.prayerSource === 'ISNA' && styles.methodTextSelected]}>ISNA</Text>
              </Pressable>
              <Pressable
                onPress={toggleMasjidPicker}
                style={[styles.method, settings.prayerSource === 'NearestMasjid' && styles.methodSelected]}
              >
                <Text numberOfLines={1} style={[styles.methodText, settings.prayerSource === 'NearestMasjid' && styles.methodTextSelected]}>{masjidLoading ? 'Finding…' : `Nearest Masjid ${settings.prayerSource === 'NearestMasjid' ? masjidPickerExpanded ? '⌃' : '⌄' : ''}`}</Text>
              </Pressable>
            </View>
            {settings.prayerSource === 'NearestMasjid' && settings.selectedMasjid && !masjidPickerExpanded ? (
              <Pressable onPress={toggleMasjidPicker} style={styles.selectedMasjidSummary}>
                <View style={styles.masjidText}>
                  <Text numberOfLines={1} style={styles.masjidName}>{settings.selectedMasjid.name}</Text>
                  <Text style={styles.masjidMeta}>{formatDistance(settings.selectedMasjid.distanceMeters)} away</Text>
                </View>
                <Text style={styles.expandHint}>›</Text>
              </Pressable>
            ) : null}
          </View>
          {settings.prayerSource === 'NearestMasjid' && masjidPickerExpanded ? (
            <Card style={styles.masjidCard}>
              <Text style={styles.masjidHeading}>NEARBY MASJIDS</Text>
              {nearbyMasjids.map((masjid, index) => {
                const selected = settings.selectedMasjid?.id === masjid.id;
                return (
                  <Pressable key={masjid.id} onPress={() => selectMasjid(masjid)} style={[styles.masjidRow, index < nearbyMasjids.length - 1 && styles.divider]}>
                    <View style={styles.masjidText}>
                      <Text style={styles.masjidName}>{masjid.name}</Text>
                      <Text style={styles.masjidMeta}>{formatDistance(masjid.distanceMeters)} • {masjid.address}</Text>
                      {masjid.timetableSource ? <Text style={styles.liveLabel}>Published timetable{masjid.publishedAsrMethod === 'Hanafi' ? " • Shafi’e Asr override" : ''}</Text> : null}
                    </View>
                    <Text style={[styles.check, selected && styles.checkSelected]}>{selected ? '✓' : '○'}</Text>
                  </Pressable>
                );
              })}
              {masjidLoading ? <Text style={styles.masjidMessage}>Checking the closest Edmonton masjids…</Text> : null}
              {masjidError ? <Text style={styles.error}>{masjidError}</Text> : null}
            </Card>
          ) : null}
          <Card style={styles.hero}>
            <View style={styles.heroContentRow}>
              <View style={styles.nextPrayerCopy}>
                <Text style={styles.eyebrow}>UPCOMING PRAYERS</Text>
                <View style={styles.upcomingHeroRow}>
                  {[liveUpcomingPrayers[0], liveUpcomingPrayers[1]].map((prayer, index) => (
                    <View key={prayer ? `${prayer.name}-${prayer.date.toISOString()}` : `empty-${index}`} style={[styles.upcomingHeroItem, index === 1 && styles.upcomingHeroItemSecond]}>
                      <Text numberOfLines={1} style={styles.nextName}>{prayer ? prayer.name === 'Dhuhr' && prayer.date.getDay() === 5 ? 'Jumuah' : prayer.name : '—'}</Text>
                      <Text style={styles.nextTime}>{prayer ? formatTime(prayer.date) : '—'}</Text>
                    </View>
                  ))}
                </View>
                <View style={styles.countdownBlock}>
                  <Text style={styles.countdownLabel}>TIME TO NEXT PRAYER</Text>
                  <Text style={styles.countdown}>{countdownText(liveNextPrayer?.date, now)}</Text>
                </View>
              </View>
              <View style={styles.weatherColumn}>
                <Text style={styles.heroCity}>{cityName || locationLabel}</Text>
                <View style={styles.temperatureBubble}>
                  <Text style={styles.temperature}>{formatTemperature(currentTemperatureC, settings.temperatureUnit)}</Text>
                  <Text style={styles.temperatureLabel}>NOW</Text>
                </View>
              </View>
            </View>
            <View style={styles.dateBlock}>
              <Text style={styles.hijriDate}>{hijriDate}</Text>
              <Text style={styles.gregorianDate}>{gregorianDate}</Text>
            </View>
          </Card>
          <View style={styles.todayHeadingRow}>
            <SectionLabel>TODAY</SectionLabel>
            <Text style={styles.todayHint}>Prayer · Iqama</Text>
          </View>
          <View style={styles.prayerGrid}>
            {prayerTimes.map((prayer) => {
              const isJumuah = friday && prayer.name === 'Dhuhr';
              const iqama = isJumuah && jumuahTimes.length
                ? jumuahTimes.map(clockText).join(' | ')
                : prayer.jamaatDate ? formatTime(prayer.jamaatDate) : null;
              return (
                <View key={prayer.name} style={styles.prayerTile}>
                  <Text numberOfLines={1} style={styles.prayerName}>{isJumuah ? 'Jumuah' : prayer.name}</Text>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={styles.time}>{formatTime(prayer.date)}</Text>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.iqamaTime, !iqama && styles.iqamaMuted]}>
                    {prayer.name === 'Sunrise' ? 'Sunrise' : `Iqama ${iqama ?? '—'}`}
                  </Text>
                </View>
              );
            })}
          </View>
          {friday && !jumuahTimes.length ? <Text style={styles.note}>Add your masjid’s Jumuah Iqama times in Settings.</Text> : null}
          <Text style={styles.note}>{sourceNote(settings.selectedMasjid, settings.prayerSource, masjidTimesStatus)} Shafi’e/Hanafi Asr stays controlled in Settings.</Text>
        </>
      )}
    </Screen>
  );
}

function formatDistance(meters: number) {
  if (meters < 1000) return `${Math.max(10, Math.round(meters / 10) * 10)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

function sourceNote(
  masjid: MasjidLocation | null,
  source: 'ISNA' | 'NearestMasjid',
  status: 'calculated' | 'loading' | 'live' | 'fallback',
) {
  if (source === 'ISNA' || !masjid) return 'Calculated at your current location using ISNA.';
  if (status === 'loading') return `Loading ${masjid.name}’s published timetable; showing ISNA for now.`;
  if (status === 'fallback') return `${masjid.name}’s live timetable is unavailable; showing ISNA at the masjid location.`;
  if (status === 'live' && masjid.publishedAsrMethod === 'Hanafi') return `Using ${masjid.name}’s published times, except Asr is calculated with ISNA + your Shafi’e setting.`;
  if (status === 'live') return `Using ${masjid.name}’s published timetable.`;
  return `Calculated at ${masjid.name} using ISNA.`;
}

const styles = StyleSheet.create({
  topUtilityRow: { minHeight: 78, flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  trackingButton: { width: '39%', borderRadius: 15, backgroundColor: colors.sagePale, paddingHorizontal: 12, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  trackingButtonWide: { width: '100%', minHeight: 62 },
  trackingCopy: { flex: 1, minWidth: 0 },
  trackingTitle: { color: colors.sageDark, fontSize: 14, fontWeight: '800' },
  trackingSubtitle: { color: colors.secondary, fontSize: 11, lineHeight: 14, marginTop: 2 },
  trackingArrow: { color: colors.sageDark, fontSize: 25, lineHeight: 28 },
  pressed: { opacity: 0.74 },
  locationBar: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 15, backgroundColor: colors.card, borderColor: colors.line, borderWidth: StyleSheet.hairlineWidth, paddingLeft: 11, paddingRight: 7, paddingVertical: 8 },
  locationCopy: { flex: 1 },
  locationLabel: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  locationAddress: { color: colors.secondary, fontSize: 11, lineHeight: 14, marginTop: 2 },
  locationCity: { color: colors.secondary, fontSize: 11, lineHeight: 14, marginTop: 2 },
  refreshButton: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.sagePale, alignItems: 'center', justifyContent: 'center' },
  refreshDisabled: { opacity: 0.55 },
  refreshText: { color: colors.sageDark, fontSize: 17, lineHeight: 18, fontWeight: '800' },
  sourceCompactRow: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  methodRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  method: { borderColor: colors.line, borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: colors.card },
  methodSelected: { backgroundColor: colors.sage, borderColor: colors.sage },
  methodText: { color: colors.secondary, fontSize: 12, fontWeight: '700' },
  methodTextSelected: { color: '#fff' },
  selectedMasjidSummary: { flex: 1, minWidth: 0, borderRadius: 12, backgroundColor: colors.sagePale, paddingHorizontal: 10, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  expandHint: { color: colors.sageDark, fontSize: 20, lineHeight: 22, fontWeight: '800' },
  masjidCard: { paddingVertical: 6 },
  masjidHeading: { color: colors.secondary, fontSize: 11, fontWeight: '800', letterSpacing: 1.1, marginBottom: 2 },
  masjidRow: { minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8 },
  masjidText: { flex: 1, paddingRight: 12 },
  masjidName: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  masjidMeta: { color: colors.secondary, fontSize: 11, lineHeight: 16, marginTop: 2 },
  liveLabel: { color: colors.teal, fontSize: 11, fontWeight: '700', marginTop: 3 },
  check: { color: colors.line, fontSize: 23, fontWeight: '800' },
  checkSelected: { color: colors.teal },
  masjidMessage: { color: colors.secondary, fontSize: 12, paddingVertical: 10 },
  error: { color: colors.danger, fontSize: 12, lineHeight: 17, paddingVertical: 8 },
  hero: { backgroundColor: colors.sageDark, minHeight: 230, justifyContent: 'center' },
  heroContentRow: { flexDirection: 'row', alignItems: 'stretch', justifyContent: 'space-between' },
  eyebrow: { color: '#D8E5D8', fontSize: 12, fontWeight: '800', letterSpacing: 1.4 },
  weatherColumn: { alignItems: 'center', justifyContent: 'center' },
  heroCity: { color: '#D8E5D8', fontSize: 11, fontWeight: '800', marginBottom: 4 },
  temperatureBubble: { minWidth: 60, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 8 },
  temperature: { color: '#fff', fontSize: 20, fontWeight: '900' },
  temperatureLabel: { color: '#BFD3C3', fontSize: 8, fontWeight: '900', letterSpacing: 1, marginTop: 1 },
  nextPrayerCopy: { flex: 1, paddingRight: 14 },
  upcomingHeroRow: { flexDirection: 'row', alignItems: 'stretch', marginTop: spacing.xs },
  upcomingHeroItem: { flex: 1, minWidth: 0, paddingRight: 8 },
  upcomingHeroItemSecond: { borderLeftColor: 'rgba(255,255,255,0.18)', borderLeftWidth: StyleSheet.hairlineWidth, paddingLeft: 10, paddingRight: 0 },
  nextName: { color: '#fff', fontSize: 25, fontFamily: 'Georgia' },
  nextTime: { color: '#D8E5D8', fontSize: 19, fontWeight: '700', marginTop: 2 },
  countdownBlock: { alignItems: 'flex-start', marginTop: 9 },
  countdown: { color: '#fff', fontSize: 23, fontWeight: '900', fontVariant: ['tabular-nums'], marginTop: 3 },
  countdownLabel: { color: '#E4EEE6', fontSize: 9, fontWeight: '900', letterSpacing: 0.45 },
  dateBlock: { borderTopColor: 'rgba(255,255,255,0.18)', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 11, marginTop: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  gregorianDate: { flex: 1, color: '#F4F7F4', fontSize: 12, fontWeight: '700', textAlign: 'right' },
  hijriDate: { flex: 1, color: '#CFE0D2', fontSize: 12, fontWeight: '600' },
  divider: { borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth },
  todayHeadingRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  todayHint: { color: colors.secondary, fontSize: 10, fontWeight: '700' },
  prayerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  prayerTile: { width: '31.9%', minHeight: 74, borderRadius: 14, backgroundColor: colors.card, borderColor: colors.line, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 9, paddingVertical: 8, justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.025, shadowRadius: 8, shadowOffset: { width: 0, height: 3 } },
  prayerName: { color: colors.secondary, fontSize: 11, fontWeight: '800' },
  time: { color: colors.ink, fontSize: 17, lineHeight: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  iqamaTime: { color: colors.sageDark, fontSize: 9, lineHeight: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  iqamaMuted: { color: colors.secondary, fontWeight: '600' },
  note: { color: colors.secondary, fontSize: 12, lineHeight: 18, paddingHorizontal: spacing.xs },
});
