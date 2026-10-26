import { StyleSheet, Text, View } from 'react-native';

import { Card, PrimaryButton, Screen, SectionLabel } from '@/components/primitives';
import { useApp } from '@/context/app-provider';
import { colors } from '@/theme';

function clockText(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function durationText(start: string, end?: string) {
  const minutes = Math.max(0, Math.floor(((end ? new Date(end) : new Date()).getTime() - new Date(start).getTime()) / 60000));
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

export default function WorkScreen() {
  const { activeSession, settings, toggleWorkSession, workSessions } = useApp();
  return (
    <Screen title="Work">
      <Card style={styles.hero}>
        <Text style={styles.eyebrow}>{activeSession ? 'ON SHIFT' : 'OFF SHIFT'}</Text>
        <Text style={styles.schedule}>{clockText(settings.workStartMinutes)} – {clockText(settings.workEndMinutes)}</Text>
        {activeSession ? <Text style={styles.started}>Started {new Date(activeSession.clockIn).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Text> : null}
        <PrimaryButton label={activeSession ? 'Clock out' : 'Clock in'} icon="↪" onPress={toggleWorkSession} />
      </Card>
      <SectionLabel>HISTORY</SectionLabel>
      {workSessions.length === 0 ? (
        <Card><Text style={styles.empty}>Your completed shifts will appear here.</Text></Card>
      ) : workSessions.map((session) => (
        <Card key={session.id} style={styles.session}>
          <View>
            <Text style={styles.day}>{new Date(session.clockIn).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}</Text>
            <Text style={styles.range}>{new Date(session.clockIn).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} – {session.clockOut ? new Date(session.clockOut).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'Now'}</Text>
          </View>
          <Text style={styles.duration}>{durationText(session.clockIn, session.clockOut)}</Text>
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { minHeight: 190, justifyContent: 'center' },
  eyebrow: { color: colors.secondary, fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
  schedule: { color: colors.ink, fontSize: 32, fontWeight: '700', marginVertical: 4, fontVariant: ['tabular-nums'] },
  started: { color: colors.secondary, fontSize: 14 },
  empty: { color: colors.secondary, textAlign: 'center' },
  session: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  day: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  range: { color: colors.secondary, fontSize: 13, marginTop: 4 },
  duration: { color: colors.sageDark, fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
