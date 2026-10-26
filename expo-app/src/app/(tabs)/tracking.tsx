import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, PrimaryButton, Screen } from '@/components/primitives';
import { useApp } from '@/context/app-provider';
import { colors } from '@/theme';
import { PrayerName, PrayerStatus, TrackablePrayer } from '@/types';

const statuses: PrayerStatus[] = ['Done', 'Late', 'Missed'];
type PrayerStatuses = Partial<Record<PrayerName, PrayerStatus>>;

function sameDay(left: Date, right: Date) {
  return left.getFullYear() === right.getFullYear()
    && left.getMonth() === right.getMonth()
    && left.getDate() === right.getDate();
}

function changeDay(date: Date, amount: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

function CalendarPicker({ visible, value, onClose, onSelect }: {
  visible: boolean;
  value: Date;
  onClose: () => void;
  onSelect: (date: Date) => void;
}) {
  const [month, setMonth] = useState(new Date(value.getFullYear(), value.getMonth(), 1));
  const days = useMemo(() => {
    const leading = month.getDay();
    const total = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return [...Array(leading).fill(null), ...Array.from({ length: total }, (_, index) => index + 1)];
  }, [month]);

  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.calendar} onPress={() => undefined}>
          <View style={styles.monthHeader}>
            <Pressable onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} style={styles.calendarArrow}><Text style={styles.arrowText}>‹</Text></Pressable>
            <Text style={styles.monthTitle}>{month.toLocaleDateString([], { month: 'long', year: 'numeric' })}</Text>
            <Pressable onPress={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} style={styles.calendarArrow}><Text style={styles.arrowText}>›</Text></Pressable>
          </View>
          <View style={styles.weekdays}>{['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => <Text key={`${day}-${index}`} style={styles.weekday}>{day}</Text>)}</View>
          <View style={styles.dayGrid}>
            {days.map((day, index) => {
              const date = day ? new Date(month.getFullYear(), month.getMonth(), day) : null;
              const selected = date ? sameDay(date, value) : false;
              return (
                <Pressable
                  key={`${day ?? 'blank'}-${index}`}
                  disabled={!date}
                  onPress={() => { if (date) { onSelect(date); onClose(); } }}
                  style={[styles.dayCell, selected && styles.daySelected]}>
                  <Text style={[styles.dayText, selected && styles.daySelectedText]}>{day ?? ''}</Text>
                </Pressable>
              );
            })}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export default function TrackingScreen() {
  const { getPrayerStatuses, savePrayerStatuses, settings } = useApp();
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [draft, setDraft] = useState<PrayerStatuses>(() => getPrayerStatuses(new Date()));
  const [saved, setSaved] = useState(false);
  const friday = selectedDate.getDay() === 5;
  const prayers: TrackablePrayer[] = friday
    ? ['Fajr', 'Jumuah', 'Asr', 'Maghrib', 'Isha']
    : ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

  const selectDate = (date: Date) => {
    setSelectedDate(date);
    setDraft(getPrayerStatuses(date));
    setSaved(false);
  };

  const dateLabel = selectedDate.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  return (
    <Screen title="Prayer Tracking">
      <Pressable onPress={() => router.back()} style={styles.backButton}><Text style={styles.backText}>‹  Back to Prayer Times</Text></Pressable>
      <Card style={styles.datePicker}>
        <Pressable onPress={() => selectDate(changeDay(selectedDate, -1))} style={styles.dateArrow}><Text style={styles.arrowText}>‹</Text></Pressable>
        <Pressable onPress={() => setCalendarOpen(true)} style={styles.dateButton}>
          <Text style={styles.date}>{dateLabel}</Text>
          <Text style={styles.chooseDate}>Tap to choose a date</Text>
        </Pressable>
        <Pressable onPress={() => selectDate(changeDay(selectedDate, 1))} style={styles.dateArrow}><Text style={styles.arrowText}>›</Text></Pressable>
      </Card>
      {friday ? <Text style={styles.fridayNote}>Friday: Dhuhr is replaced with Jumuah{settings.jumuahTimes.length ? ` • ${settings.jumuahTimes.map((time) => `${Math.floor(time / 60) % 12 || 12}:${String(time % 60).padStart(2, '0')} ${time >= 720 ? 'PM' : 'AM'}`).join(' | ')}` : ''}</Text> : null}
      {prayers.map((prayer) => (
        <Card key={prayer} style={styles.card}>
          <Text style={styles.prayer}>{prayer}</Text>
          <View style={styles.statusRow}>
            {statuses.map((status) => {
              const selected = draft[prayer] === status;
              return (
                <Pressable key={status} onPress={() => { setDraft((current) => ({ ...current, [prayer]: status })); setSaved(false); }} style={({ pressed }) => [styles.status, selected && styles.selected, pressed && styles.pressed]}>
                  <Text style={[styles.statusText, selected && styles.selectedText]}>{status}</Text>
                </Pressable>
              );
            })}
          </View>
        </Card>
      ))}
      <PrimaryButton label="Save this day" icon="✓" onPress={() => { savePrayerStatuses(selectedDate, draft); setSaved(true); }} />
      {saved ? <Text style={styles.saved}>Saved on this iPhone</Text> : null}
      <CalendarPicker key={selectedDate.toISOString()} visible={calendarOpen} value={selectedDate} onClose={() => setCalendarOpen(false)} onSelect={selectDate} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  backButton: { alignSelf: 'flex-start', backgroundColor: colors.sagePale, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 9 },
  backText: { color: colors.sageDark, fontSize: 13, fontWeight: '800' },
  datePicker: { flexDirection: 'row', alignItems: 'center', padding: 10 },
  dateButton: { flex: 1, alignItems: 'center', paddingVertical: 4 },
  dateArrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: colors.sagePale },
  date: { color: colors.ink, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  chooseDate: { color: colors.secondary, fontSize: 11, marginTop: 3 },
  fridayNote: { color: colors.sageDark, backgroundColor: colors.sagePale, borderRadius: 12, padding: 12, fontSize: 13, lineHeight: 18 },
  card: { gap: 14 },
  prayer: { color: colors.ink, fontSize: 20, fontFamily: 'Georgia' },
  statusRow: { flexDirection: 'row', gap: 8 },
  status: { flex: 1, alignItems: 'center', paddingVertical: 11, borderRadius: 999, borderColor: colors.line, borderWidth: 1 },
  selected: { backgroundColor: colors.sage, borderColor: colors.sage },
  statusText: { color: colors.secondary, fontSize: 13, fontWeight: '700' },
  selectedText: { color: '#fff' },
  pressed: { opacity: 0.72 },
  saved: { color: colors.sageDark, fontWeight: '700', textAlign: 'center' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.36)', justifyContent: 'center', padding: 24 },
  calendar: { backgroundColor: colors.card, borderRadius: 22, padding: 18, gap: 12 },
  monthHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthTitle: { color: colors.ink, fontSize: 18, fontWeight: '700' },
  calendarArrow: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  arrowText: { color: colors.sageDark, fontSize: 30, lineHeight: 32 },
  weekdays: { flexDirection: 'row' },
  weekday: { width: '14.285%', color: colors.secondary, textAlign: 'center', fontSize: 12, fontWeight: '700' },
  dayGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCell: { width: '14.285%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 99 },
  daySelected: { backgroundColor: colors.sage },
  dayText: { color: colors.ink, fontSize: 14 },
  daySelectedText: { color: '#fff', fontWeight: '800' },
});
