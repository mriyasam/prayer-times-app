import { StyleSheet, Text, View } from 'react-native';

import { Card, EmptyLocation, Screen, SectionLabel } from '@/components/primitives';
import { useApp } from '@/context/app-provider';
import { formatTime } from '@/lib/prayer-times';
import { colors, spacing } from '@/theme';

export default function PrayerScreen() {
  const { coordinates, locationLabel, locationError, nextPrayer, prayerTimes, requestLocation } = useApp();

  return (
    <Screen title="Prayer Times">
      {!coordinates ? (
        <EmptyLocation purpose="For accurate prayer times and Qibla direction." error={locationError} onPress={requestLocation} />
      ) : (
        <>
          <Text style={styles.location}>⌖  {locationLabel}</Text>
          <Card style={styles.hero}>
            <Text style={styles.eyebrow}>NEXT PRAYER</Text>
            <Text style={styles.nextName}>{nextPrayer?.name ?? '—'}</Text>
            <Text style={styles.nextTime}>{nextPrayer ? formatTime(nextPrayer.date) : '—'}</Text>
          </Card>
          <SectionLabel>TODAY</SectionLabel>
          <Card style={styles.listCard}>
            {prayerTimes.map((prayer, index) => (
              <View key={prayer.name} style={[styles.row, index < prayerTimes.length - 1 && styles.divider]}>
                <Text style={styles.prayerName}>{prayer.name}</Text>
                <Text style={styles.time}>{formatTime(prayer.date)}</Text>
              </View>
            ))}
          </Card>
          <Text style={styles.note}>Calculated on your phone using Muslim World League parameters. Choose Shafi or Hanafi Asr in Settings.</Text>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  location: { color: colors.secondary, fontSize: 14, marginTop: -6 },
  hero: { backgroundColor: colors.sageDark, minHeight: 170, justifyContent: 'center' },
  eyebrow: { color: '#D8E5D8', fontSize: 12, fontWeight: '800', letterSpacing: 1.4 },
  nextName: { color: '#fff', fontSize: 34, fontFamily: 'Georgia', marginTop: spacing.xs },
  nextTime: { color: '#D8E5D8', fontSize: 24, fontWeight: '700', marginTop: 2 },
  listCard: { paddingVertical: 4, gap: 0 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  divider: { borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth },
  prayerName: { color: colors.ink, fontSize: 17, fontWeight: '600' },
  time: { color: colors.secondary, fontSize: 17, fontVariant: ['tabular-nums'] },
  note: { color: colors.secondary, fontSize: 12, lineHeight: 18, paddingHorizontal: spacing.xs },
});
