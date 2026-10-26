import { PropsWithChildren, ReactNode } from 'react';
import { Pressable, ScrollView, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useApp } from '@/context/app-provider';
import { formatTime } from '@/lib/prayer-times';
import { colors, spacing } from '@/theme';

export function Screen({ title, children, showPrayerStrip = true }: PropsWithChildren<{ title: string; showPrayerStrip?: boolean }>) {
  const { upcomingPrayers } = useApp();
  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.pageHeader}>
          <Text numberOfLines={1} style={styles.appTitle}>Darul Ilm</Text>
          <Text style={styles.pageTitle}>{title}</Text>
          {showPrayerStrip && upcomingPrayers.length ? (
            <View style={styles.prayerStrip}>
              {upcomingPrayers.slice(0, 2).map((prayer, index) => (
                <View key={`${prayer.name}-${prayer.date.toISOString()}`} style={styles.prayerStripItem}>
                  {index ? <Text style={styles.prayerStripDivider}>•</Text> : null}
                  <Text style={styles.prayerStripName}>{prayer.name === 'Dhuhr' && prayer.date.getDay() === 5 ? 'Jumuah' : prayer.name}</Text>
                  <Text style={styles.prayerStripTime}>{formatTime(prayer.date)}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Card({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionLabel({ children }: PropsWithChildren) {
  return <Text style={styles.sectionLabel}>{children}</Text>;
}

export function PrimaryButton({ label, icon, onPress }: { label: string; icon?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
      <Text style={styles.primaryButtonText}>{icon ? `${icon}  ` : ''}{label}</Text>
    </Pressable>
  );
}

export function EmptyLocation({ purpose, error, onPress }: { purpose: string; error?: string | null; onPress: () => void }) {
  return (
    <Card>
      <View style={styles.iconBubble}><Text style={styles.iconText}>⌖</Text></View>
      <Text style={styles.cardTitle}>Allow location</Text>
      <Text style={styles.body}>{purpose}</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <PrimaryButton label="Allow access" onPress={onPress} />
    </Card>
  );
}

export function SettingRow({ icon, title, subtitle, trailing }: { icon: string; title: string; subtitle?: string; trailing?: ReactNode }) {
  return (
    <View style={styles.settingRow}>
      <View style={styles.smallIcon}><Text>{icon}</Text></View>
      <View style={styles.settingCopy}>
        <Text style={styles.settingTitle}>{title}</Text>
        {subtitle ? <Text style={styles.settingSubtitle}>{subtitle}</Text> : null}
      </View>
      {trailing}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  scrollContent: { padding: spacing.md, paddingBottom: 36, gap: spacing.md },
  pageHeader: { gap: 1, marginBottom: 4 },
  appTitle: { color: colors.ink, fontSize: 32, lineHeight: 38, fontFamily: 'Georgia' },
  pageTitle: { color: colors.sageDark, fontSize: 14, lineHeight: 19, fontWeight: '800', letterSpacing: 0.8 },
  prayerStrip: { minHeight: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 3 },
  prayerStripItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  prayerStripDivider: { color: colors.line, fontSize: 12, marginRight: 5 },
  prayerStripName: { color: colors.secondary, fontSize: 10, fontWeight: '800' },
  prayerStripTime: { color: colors.sageDark, fontSize: 10, fontWeight: '900', fontVariant: ['tabular-nums'] },
  card: { backgroundColor: colors.card, borderColor: colors.line, borderWidth: StyleSheet.hairlineWidth, borderRadius: 18, padding: spacing.lg, gap: spacing.sm, shadowColor: '#000', shadowOpacity: 0.04, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  cardTitle: { color: colors.ink, fontSize: 22, fontFamily: 'Georgia' },
  body: { color: colors.secondary, fontSize: 15, lineHeight: 21 },
  sectionLabel: { color: colors.secondary, fontSize: 12, fontWeight: '700', letterSpacing: 1.2, marginTop: 6 },
  primaryButton: { backgroundColor: colors.sage, borderRadius: 999, paddingVertical: 14, alignItems: 'center', marginTop: 6 },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  pressed: { opacity: 0.78 },
  iconBubble: { width: 42, height: 42, borderRadius: 12, backgroundColor: colors.sagePale, alignItems: 'center', justifyContent: 'center' },
  iconText: { color: colors.sageDark, fontSize: 24 },
  error: { color: colors.danger, fontSize: 13 },
  settingRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth },
  smallIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.sagePale, alignItems: 'center', justifyContent: 'center' },
  settingCopy: { flex: 1 },
  settingTitle: { color: colors.ink, fontSize: 16, fontWeight: '600' },
  settingSubtitle: { color: colors.secondary, marginTop: 2, fontSize: 13 },
});
