import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';

import { Card, Screen, SectionLabel, SettingRow } from '@/components/primitives';
import { useApp } from '@/context/app-provider';
import { colors } from '@/theme';

function clockText(minutes: number) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function Stepper({ value, label, onChange }: { value: string; label: string; onChange: (delta: number) => void }) {
  return (
    <SettingRow icon="◷" title={label} trailing={
      <View style={styles.stepper}>
        <Pressable onPress={() => onChange(-1)} style={styles.stepButton}><Text style={styles.stepText}>−</Text></Pressable>
        <Text style={styles.stepValue}>{value}</Text>
        <Pressable onPress={() => onChange(1)} style={styles.stepButton}><Text style={styles.stepText}>＋</Text></Pressable>
      </View>
    } />
  );
}

export default function SettingsScreen() {
  const { coordinates, locationLabel, requestLocation, settings, updateSettings } = useApp();
  const toggleColor = { false: '#CDD1CC', true: colors.teal };
  return (
    <Screen title="Settings">
      {!coordinates ? (
        <Pressable onPress={requestLocation} style={styles.locationBanner}>
          <Text style={styles.bannerTitle}>Allow location</Text>
          <Text style={styles.bannerBody}>Required for prayer times and Qibla</Text>
        </Pressable>
      ) : (
        <View style={styles.locationBanner}>
          <Text style={styles.bannerTitle}>Location ready</Text>
          <Text style={styles.bannerBody}>{locationLabel}</Text>
        </View>
      )}
      <SectionLabel>PRAYER</SectionLabel>
      <Card style={styles.group}>
        <SettingRow icon="☀" title="Asr method" trailing={<Pressable onPress={() => updateSettings({ madhab: settings.madhab === 'Shafi' ? 'Hanafi' : 'Shafi' })} style={styles.pill}><Text style={styles.pillText}>{settings.madhab}</Text></Pressable>} />
        {settings.jumuahTimes.map((minutes, index) => (
          <Stepper
            key={`jumuah-${index}`}
            value={clockText(minutes)}
            label={`Jumuah ${index + 1}`}
            onChange={(delta) => updateSettings({ jumuahTimes: settings.jumuahTimes.map((time, timeIndex) => timeIndex === index ? Math.min(1425, Math.max(0, time + delta * 15)) : time) })}
          />
        ))}
        <View style={styles.jumuahActions}>
          {settings.jumuahTimes.length < 2 ? <Pressable onPress={() => updateSettings({ jumuahTimes: [...settings.jumuahTimes, settings.jumuahTimes.length ? 15 * 60 : 13 * 60 + 30] })} style={styles.linkButton}><Text style={styles.linkButtonText}>＋ Add Jumuah time</Text></Pressable> : null}
          {settings.jumuahTimes.length ? <Pressable onPress={() => updateSettings({ jumuahTimes: settings.jumuahTimes.slice(0, -1) })} style={styles.linkButton}><Text style={styles.removeText}>Remove last</Text></Pressable> : null}
        </View>
        <SettingRow icon="♢" title="Adhan alerts" subtitle="Scheduling will be added after phone testing" trailing={<Switch value={settings.adhanAlerts} onValueChange={(value) => updateSettings({ adhanAlerts: value })} trackColor={toggleColor} />} />
        <SettingRow icon="♨" title="Temperature" trailing={<Pressable onPress={() => updateSettings({ temperatureUnit: settings.temperatureUnit === '°F' ? '°C' : '°F' })} style={styles.pill}><Text style={styles.pillText}>{settings.temperatureUnit}</Text></Pressable>} />
      </Card>
      <SectionLabel>WORK</SectionLabel>
      <Card style={styles.group}>
        <SettingRow icon="◷" title="Reminders" trailing={<Switch value={settings.workReminders} onValueChange={(value) => updateSettings({ workReminders: value })} trackColor={toggleColor} />} />
        <SettingRow icon="◖" title="Sound" trailing={<Switch value={settings.sound} onValueChange={(value) => updateSettings({ sound: value })} trackColor={toggleColor} />} />
        <SettingRow icon="≋" title="Vibrate" trailing={<Switch value={settings.vibrate} onValueChange={(value) => updateSettings({ vibrate: value })} trackColor={toggleColor} />} />
        <Stepper value={clockText(settings.workStartMinutes)} label="Start" onChange={(delta) => updateSettings({ workStartMinutes: Math.min(1425, Math.max(0, settings.workStartMinutes + delta * 15)) })} />
        <Stepper value={clockText(settings.workEndMinutes)} label="End" onChange={(delta) => updateSettings({ workEndMinutes: Math.min(1425, Math.max(0, settings.workEndMinutes + delta * 15)) })} />
        <Stepper value={`${settings.remindBeforeMinutes}m`} label="Remind before" onChange={(delta) => updateSettings({ remindBeforeMinutes: Math.min(60, Math.max(0, settings.remindBeforeMinutes + delta * 5)) })} />
      </Card>
      <Text style={styles.privacy}>Your location, prayer tracking, and work history stay on this device.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  locationBanner: { backgroundColor: colors.sageDark, borderRadius: 18, padding: 20, gap: 5 },
  bannerTitle: { color: '#fff', fontSize: 20, fontFamily: 'Georgia' },
  bannerBody: { color: '#D8E5D8', fontSize: 14 },
  group: { paddingVertical: 0, gap: 0 },
  pill: { minWidth: 58, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.sagePale, borderRadius: 999, alignItems: 'center' },
  pillText: { color: colors.sageDark, fontWeight: '700' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepButton: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.sagePale, alignItems: 'center', justifyContent: 'center' },
  stepText: { color: colors.sageDark, fontSize: 18, fontWeight: '700' },
  stepValue: { minWidth: 46, color: colors.ink, fontWeight: '700', textAlign: 'center', fontVariant: ['tabular-nums'] },
  jumuahActions: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  linkButton: { paddingVertical: 9 },
  linkButtonText: { color: colors.sageDark, fontWeight: '800', fontSize: 13 },
  removeText: { color: colors.danger, fontWeight: '700', fontSize: 12 },
  privacy: { color: colors.secondary, fontSize: 12, lineHeight: 18, textAlign: 'center', paddingHorizontal: 20 },
});
