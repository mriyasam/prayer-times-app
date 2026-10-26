import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, EmptyLocation, Screen, SectionLabel } from '@/components/primitives';
import { useApp } from '@/context/app-provider';
import { calculationMethodLabels, formatTime } from '@/lib/prayer-times';
import { colors, spacing } from '@/theme';
import { CalculationMethodSetting } from '@/types';

const methods = Object.keys(calculationMethodLabels) as CalculationMethodSetting[];

function clockText(minutes: number) {
  const hour = Math.floor(minutes / 60);
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`;
}

export default function PrayerScreen() {
  const { coordinates, locationLabel, locationError, nextPrayer, prayerTimes, requestLocation, settings, updateSettings } = useApp();
  const friday = new Date().getDay() === 5;

  return (
    <Screen title="Prayer Times">
      <Pressable onPress={() => router.push('/(tabs)/tracking')} style={({ pressed }) => [styles.trackingButton, pressed && styles.pressed]}>
        <View><Text style={styles.trackingTitle}>Prayer Tracking</Text><Text style={styles.trackingSubtitle}>Record today or choose another date</Text></View>
        <Text style={styles.trackingArrow}>›</Text>
      </Pressable>
      {!coordinates ? (
        <EmptyLocation purpose="For accurate prayer times and Qibla direction." error={locationError} onPress={requestLocation} />
      ) : (
        <>
          <Pressable onPress={requestLocation}><Text style={styles.location}>⌖  {locationLabel}  ↻</Text></Pressable>
          <SectionLabel>CALCULATION METHOD</SectionLabel>
          <View style={styles.methodRow}>
            {methods.map((method) => {
              const selected = settings.calculationMethod === method;
              return (
                <Pressable key={method} onPress={() => updateSettings({ calculationMethod: method })} style={[styles.method, selected && styles.methodSelected]}>
                  <Text style={[styles.methodText, selected && styles.methodTextSelected]}>{calculationMethodLabels[method]}</Text>
                </Pressable>
              );
            })}
          </View>
          <Card style={styles.hero}>
            <Text style={styles.eyebrow}>NEXT PRAYER</Text>
            <Text style={styles.nextName}>{nextPrayer?.name ?? '—'}</Text>
            <Text style={styles.nextTime}>{nextPrayer ? formatTime(nextPrayer.date) : '—'}</Text>
          </Card>
          <SectionLabel>TODAY</SectionLabel>
          <Card style={styles.listCard}>
            {prayerTimes.map((prayer, index) => (
              <View key={prayer.name} style={[styles.row, index < prayerTimes.length - 1 && styles.divider]}>
                <View>
                  <Text style={styles.prayerName}>{friday && prayer.name === 'Dhuhr' ? 'Jumuah' : prayer.name}</Text>
                  {friday && prayer.name === 'Dhuhr' && settings.jumuahTimes.length ? <Text style={styles.jumuahTimes}>{settings.jumuahTimes.map(clockText).join('  |  ')}</Text> : null}
                </View>
                <Text style={styles.time}>{friday && prayer.name === 'Dhuhr' && settings.jumuahTimes.length ? 'Jamaat' : formatTime(prayer.date)}</Text>
              </View>
            ))}
          </Card>
          {friday && !settings.jumuahTimes.length ? <Text style={styles.note}>Add your masjid’s Jumuah jamaat times in Settings.</Text> : null}
          <Text style={styles.note}>Calculated on your phone using {calculationMethodLabels[settings.calculationMethod]} parameters. Choose Shafi or Hanafi Asr in Settings.</Text>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  trackingButton: { minHeight: 68, borderRadius: 17, backgroundColor: colors.sagePale, paddingHorizontal: 18, paddingVertical: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  trackingTitle: { color: colors.sageDark, fontSize: 17, fontWeight: '800' },
  trackingSubtitle: { color: colors.secondary, fontSize: 12, marginTop: 3 },
  trackingArrow: { color: colors.sageDark, fontSize: 30, lineHeight: 32 },
  pressed: { opacity: 0.74 },
  location: { color: colors.secondary, fontSize: 14, marginTop: -6 },
  methodRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  method: { borderColor: colors.line, borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: colors.card },
  methodSelected: { backgroundColor: colors.sage, borderColor: colors.sage },
  methodText: { color: colors.secondary, fontSize: 12, fontWeight: '700' },
  methodTextSelected: { color: '#fff' },
  hero: { backgroundColor: colors.sageDark, minHeight: 170, justifyContent: 'center' },
  eyebrow: { color: '#D8E5D8', fontSize: 12, fontWeight: '800', letterSpacing: 1.4 },
  nextName: { color: '#fff', fontSize: 34, fontFamily: 'Georgia', marginTop: spacing.xs },
  nextTime: { color: '#D8E5D8', fontSize: 24, fontWeight: '700', marginTop: 2 },
  listCard: { paddingVertical: 4, gap: 0 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  divider: { borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth },
  prayerName: { color: colors.ink, fontSize: 17, fontWeight: '600' },
  jumuahTimes: { color: colors.sageDark, fontSize: 12, fontWeight: '700', marginTop: 3 },
  time: { color: colors.secondary, fontSize: 17, fontVariant: ['tabular-nums'] },
  note: { color: colors.secondary, fontSize: 12, lineHeight: 18, paddingHorizontal: spacing.xs },
});
