import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, Screen } from '@/components/primitives';
import { useApp } from '@/context/app-provider';
import { colors } from '@/theme';
import { PrayerStatus, TrackablePrayer } from '@/types';

const prayers: TrackablePrayer[] = ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];
const statuses: PrayerStatus[] = ['Done', 'Late', 'Missed'];

export default function TrackingScreen() {
  const { setPrayerStatus, todayStatuses } = useApp();
  const today = new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric' }).format(new Date());
  return (
    <Screen title="Tracking">
      <Text style={styles.date}>{today}</Text>
      {prayers.map((prayer) => (
        <Card key={prayer} style={styles.card}>
          <Text style={styles.prayer}>{prayer}</Text>
          <View style={styles.statusRow}>
            {statuses.map((status) => {
              const selected = todayStatuses[prayer] === status;
              return (
                <Pressable key={status} onPress={() => setPrayerStatus(prayer, status)} style={({ pressed }) => [styles.status, selected && styles.selected, pressed && styles.pressed]}>
                  <Text style={[styles.statusText, selected && styles.selectedText]}>{status}</Text>
                </Pressable>
              );
            })}
          </View>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  date: { color: colors.secondary, fontSize: 16, fontWeight: '600', marginTop: -7 },
  card: { gap: 14 },
  prayer: { color: colors.ink, fontSize: 20, fontFamily: 'Georgia' },
  statusRow: { flexDirection: 'row', gap: 8 },
  status: { flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: 999, borderColor: colors.line, borderWidth: 1 },
  selected: { backgroundColor: colors.sage, borderColor: colors.sage },
  statusText: { color: colors.secondary, fontSize: 13, fontWeight: '700' },
  selectedText: { color: '#fff' },
  pressed: { opacity: 0.72 },
});
