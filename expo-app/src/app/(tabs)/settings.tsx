import { useAudioPlayer } from 'expo-audio';
import * as Notifications from 'expo-notifications';
import { useState } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { Card, Screen, SectionLabel, SettingRow } from '@/components/primitives';
import { useApp } from '@/context/app-provider';
import { colors } from '@/theme';
import type { AdhanPrayerName, AdhanSoundSetting } from '@/types';

const adhanSounds: { value: AdhanSoundSetting; label: string }[] = [
  { value: 'FajrAdhan', label: 'Fajr Adhan' },
  { value: 'NasserAlQatami', label: 'Nasser Al-Qatami' },
  { value: 'iPhoneDefault', label: 'iPhone Default' },
  { value: 'iPhoneRingtone', label: 'iPhone Ringtone' },
  { value: 'Silent', label: 'Silent' },
];
const adhanPrayers: { name: AdhanPrayerName; label: string }[] = [
  { name: 'Fajr', label: 'Fajr' },
  { name: 'Dhuhr', label: 'Dhuhr / Jumuah' },
  { name: 'Asr', label: 'Asr' },
  { name: 'Maghrib', label: 'Maghrib' },
  { name: 'Isha', label: 'Isha' },
];
const privacyUrl = 'https://github.com/mriyasam/darul-ilm-prayer-times-app/blob/main/docs/privacy.html';
const supportUrl = 'https://github.com/mriyasam/darul-ilm-prayer-times-app/blob/main/docs/support.html';

function clockText(minutes: number) {
  const hour = Math.floor(minutes / 60);
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`;
}

function reminderText(minutes: number) {
  if (!minutes) return 'Off';
  if (minutes % 60 === 0) return `${minutes / 60}h`;
  return `${minutes}m`;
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
  const { authEmail, coordinates, deleteAccount, locationAddress, locationLabel, requestLocation, settings, signOut, updateSettings } = useApp();
  const normalAdhan = useAudioPlayer(require('../../../assets/audio/nasser-al-qatami-adhan.mp3'));
  const fajrAdhan = useAudioPlayer(require('../../../assets/audio/fajr-adhan.mp3'));
  const [playingPrayer, setPlayingPrayer] = useState<AdhanPrayerName | null>(null);
  const [favoriteName, setFavoriteName] = useState('');
  const [notificationStatus, setNotificationStatus] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const toggleColor = { false: '#CDD1CC', true: colors.teal };
  const stopPreview = () => {
    normalAdhan.pause();
    fajrAdhan.pause();
    setPlayingPrayer(null);
  };
  const requestNotificationPermission = async () => {
    const permission = await Notifications.requestPermissionsAsync();
    if (permission.granted) return true;
    Alert.alert('Notifications are off', 'Allow notifications for Expo Go in iPhone Settings to hear reminder and system-sound previews.');
    setNotificationStatus('Notification permission is off.');
    return false;
  };
  const preview = async (prayer: AdhanPrayerName, sound: AdhanSoundSetting) => {
    stopPreview();
    setNotificationStatus('');
    if (sound === 'NasserAlQatami' || sound === 'FajrAdhan') {
      const player = sound === 'NasserAlQatami' ? normalAdhan : fajrAdhan;
      await player.seekTo(0);
      player.play();
      setPlayingPrayer(prayer);
      return;
    }
    if (sound === 'Silent' || !(await requestNotificationPermission())) return;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: `${prayer} sound preview`,
        body: sound === 'iPhoneRingtone' ? 'iPhone ringtone notification sound' : 'iPhone default notification sound',
        sound: sound === 'iPhoneRingtone' ? 'defaultRingtone' : 'default',
        data: { kind: 'sound-preview' },
      },
      trigger: null,
    });
    setNotificationStatus('Sound preview sent. Check the notification banner and volume.');
  };
  const testReminder = async () => {
    stopPreview();
    setNotificationStatus('');
    if (!(await requestNotificationPermission())) return;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Prayer reminder test',
        body: 'Prayer reminders are allowed on this iPhone.',
        sound: 'default',
        data: { kind: 'reminder-test' },
      },
      trigger: null,
    });
    setNotificationStatus('Test reminder sent. Check the notification banner and volume.');
  };
  const updatePrayerAdhan = (prayer: AdhanPrayerName, values: Partial<(typeof settings.prayerAdhans)[AdhanPrayerName]>) => {
    updateSettings({
      prayerAdhans: {
        ...settings.prayerAdhans,
        [prayer]: { ...settings.prayerAdhans[prayer], ...values },
      },
    });
  };
  const saveFavoritePlace = () => {
    const name = favoriteName.trim();
    if (!name || !coordinates) return;
    const existing = settings.favoritePlaces.find((place) => place.name.toLowerCase() === name.toLowerCase());
    const favorite = {
      id: existing?.id ?? `${Date.now()}`,
      name,
      address: locationAddress || locationLabel,
      latitude: coordinates.latitude,
      longitude: coordinates.longitude,
      radiusMeters: 100,
    };
    updateSettings({ favoritePlaces: [favorite, ...settings.favoritePlaces.filter((place) => place.id !== existing?.id)] });
    setFavoriteName('');
  };
  const confirmRemoveFavorite = (id: string, name: string) => {
    Alert.alert('Remove favorite place?', `${name} will no longer be recognized automatically.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => updateSettings({ favoritePlaces: settings.favoritePlaces.filter((place) => place.id !== id) }) },
    ]);
  };
  const confirmDeleteAccount = () => {
    Alert.alert(
      'Delete account permanently?',
      'Your sign-in and personal membership will be deleted. Shared family data remains available to other family members.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete account',
          style: 'destructive',
          onPress: () => {
            setDeletingAccount(true);
            void deleteAccount().then((deleted) => {
              setDeletingAccount(false);
              if (!deleted) Alert.alert('Account could not be deleted', 'Please check your connection and try again.');
            });
          },
        },
      ],
    );
  };
  return (
    <Screen title="Settings">
      {!coordinates ? (
        <Pressable onPress={requestLocation} style={styles.locationBanner}>
          <Text style={styles.bannerTitle}>Allow location</Text>
          <Text style={styles.bannerBody}>Required for prayer times and Qibla</Text>
        </Pressable>
      ) : (
        <View style={styles.locationBanner}>
          <Text style={styles.bannerTitle}>Current location</Text>
          <View style={styles.locationValue}>
            <Text style={styles.locationName}>{locationLabel}</Text>
            {locationAddress ? <Text numberOfLines={2} style={styles.locationAddress}>{locationAddress}</Text> : null}
          </View>
        </View>
      )}
      <SectionLabel>PRAYER SETTINGS</SectionLabel>
      <Card style={styles.group}>
        <SettingRow icon="☀" title="Asr method" trailing={<Pressable onPress={() => updateSettings({ madhab: settings.madhab === 'Shafi' ? 'Hanafi' : 'Shafi' })} style={styles.pill}><Text style={styles.pillText}>{settings.madhab === 'Shafi' ? "Shafi’e" : settings.madhab}</Text></Pressable>} />
        <Stepper value={reminderText(settings.prayerReminderMinutes)} label="Next prayer reminder" onChange={(delta) => updateSettings({ prayerReminderMinutes: Math.min(180, Math.max(0, settings.prayerReminderMinutes + delta * 15)) })} />
        <View style={styles.notificationTestRow}>
          <Pressable onPress={() => { void testReminder(); }} style={styles.previewButton}><Text style={styles.previewText}>Test reminder</Text></Pressable>
          {notificationStatus ? <Text style={styles.notificationStatus}>{notificationStatus}</Text> : null}
        </View>
        <View style={styles.adhanSection}>
          <Text style={styles.soundTitle}>Adhan by prayer</Text>
          <Text style={styles.soundNote}>Turn each prayer on or off and choose its audio. Fajr uses the attached Fajr recording by default; all others use Nasser Al-Qatami.</Text>
          {adhanPrayers.map(({ name, label }) => {
            const prayerSetting = settings.prayerAdhans[name];
            return (
              <View key={name} style={styles.prayerSoundRow}>
                <View style={styles.prayerSoundHeader}>
                  <Text style={styles.prayerSoundName}>{label}</Text>
                  <Switch value={prayerSetting.enabled} onValueChange={(enabled) => { stopPreview(); updatePrayerAdhan(name, { enabled }); }} trackColor={toggleColor} />
                </View>
                {prayerSetting.enabled ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.soundChoices}>
                    {adhanSounds.filter((sound) => name === 'Fajr'
                      ? sound.value !== 'NasserAlQatami'
                      : sound.value !== 'FajrAdhan').map((sound) => {
                      const selected = prayerSetting.sound === sound.value;
                      return (
                        <Pressable key={sound.value} onPress={() => { stopPreview(); setNotificationStatus(''); updatePrayerAdhan(name, { sound: sound.value }); }} style={[styles.soundChoice, selected && styles.soundSelected]}>
                          <Text style={[styles.soundChoiceText, selected && styles.soundSelectedText]}>{sound.label}</Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                ) : <Text style={styles.offText}>No adhan for this prayer</Text>}
                {prayerSetting.enabled && prayerSetting.sound !== 'Silent' ? (
                  <View style={styles.audioActions}>
                    <Pressable onPress={() => { void preview(name, prayerSetting.sound); }} style={styles.previewButton}><Text style={styles.previewText}>▶ Preview selected sound</Text></Pressable>
                    {playingPrayer === name ? <Pressable onPress={stopPreview} style={styles.stopButton}><Text style={styles.stopText}>■ Stop</Text></Pressable> : null}
                  </View>
                ) : null}
              </View>
            );
          })}
          <Text style={styles.soundBuildNote}>Custom audio can be previewed in Expo Go. Reliable scheduled playback while the app is closed requires an installed iPhone build.</Text>
        </View>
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
        <SettingRow icon="♨" title="Temperature" trailing={<Pressable onPress={() => updateSettings({ temperatureUnit: settings.temperatureUnit === '°F' ? '°C' : '°F' })} style={styles.pill}><Text style={styles.pillText}>{settings.temperatureUnit}</Text></Pressable>} />
      </Card>
      <SectionLabel>FAVORITE PLACES</SectionLabel>
      <Card style={styles.favoriteCard}>
        <Text style={styles.favoriteHelp}>Name and save where you are now. The app will recognize it whenever you are within 100 m.</Text>
        <View style={styles.favoriteAddRow}>
          <TextInput
            value={favoriteName}
            onChangeText={setFavoriteName}
            onSubmitEditing={saveFavoritePlace}
            placeholder="Parents’ home, school…"
            returnKeyType="done"
            style={styles.favoriteInput}
          />
          <Pressable disabled={!favoriteName.trim() || !coordinates} onPress={saveFavoritePlace} style={[styles.favoriteSave, (!favoriteName.trim() || !coordinates) && styles.disabled]}>
            <Text style={styles.favoriteSaveText}>Save here</Text>
          </Pressable>
        </View>
        {settings.favoritePlaces.map((place) => (
          <View key={place.id} style={styles.favoriteRow}>
            <View style={styles.favoriteCopy}>
              <Text style={styles.favoriteName}>{place.name}</Text>
              <Text style={styles.favoriteAddress}>{place.address}</Text>
            </View>
            <Pressable hitSlop={8} onPress={() => confirmRemoveFavorite(place.id, place.name)} style={styles.favoriteRemove}><Text style={styles.favoriteRemoveText}>Remove</Text></Pressable>
          </View>
        ))}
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
      <SectionLabel>ACCOUNT</SectionLabel>
      <Card style={styles.accountCard}>
        <View style={styles.accountTopRow}>
          <View style={styles.accountCopy}>
            <Text style={styles.accountTitle}>Signed in</Text>
            <Text style={styles.accountEmail}>{authEmail}</Text>
          </View>
          <Pressable onPress={() => { void signOut(); }} style={styles.signOutButton}><Text style={styles.signOutText}>Sign out</Text></Pressable>
        </View>
        <Pressable disabled={deletingAccount} onPress={confirmDeleteAccount} style={styles.deleteAccountButton}>
          <Text style={styles.deleteAccountText}>{deletingAccount ? 'Deleting account…' : 'Delete account permanently'}</Text>
        </Pressable>
        <View style={styles.accountLinks}>
          <Pressable onPress={() => { void Linking.openURL(privacyUrl); }}><Text style={styles.accountLinkText}>Privacy Policy</Text></Pressable>
          <Pressable onPress={() => { void Linking.openURL(supportUrl); }}><Text style={styles.accountLinkText}>Support</Text></Pressable>
        </View>
      </Card>
      <Text style={styles.privacy}>Prayer tracking and purchase lists sync through your private family cloud. Work history and precise location stay on this device.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  locationBanner: { minHeight: 66, backgroundColor: colors.sageDark, borderRadius: 16, paddingHorizontal: 16, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14 },
  bannerTitle: { color: '#fff', fontSize: 17, fontFamily: 'Georgia' },
  bannerBody: { flex: 1, color: '#D8E5D8', fontSize: 12, textAlign: 'right' },
  locationValue: { flex: 1, alignItems: 'flex-end' },
  locationName: { color: '#fff', fontSize: 13, fontWeight: '800', textAlign: 'right' },
  locationAddress: { color: '#C8D8CB', fontSize: 9, lineHeight: 12, marginTop: 2, textAlign: 'right' },
  favoriteCard: { paddingVertical: 10, gap: 8 },
  favoriteHelp: { color: colors.secondary, fontSize: 10, lineHeight: 14 },
  favoriteAddRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  favoriteInput: { flex: 1, minWidth: 0, minHeight: 40, borderColor: colors.line, borderWidth: 1, borderRadius: 10, backgroundColor: '#FBFBF8', color: colors.ink, fontSize: 13, paddingHorizontal: 11 },
  favoriteSave: { borderRadius: 10, backgroundColor: colors.sage, paddingHorizontal: 11, paddingVertical: 11 },
  favoriteSaveText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  disabled: { opacity: 0.45 },
  favoriteRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 8, borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 7 },
  favoriteCopy: { flex: 1, minWidth: 0 },
  favoriteName: { color: colors.ink, fontSize: 13, fontWeight: '800' },
  favoriteAddress: { color: colors.secondary, fontSize: 10, lineHeight: 14, marginTop: 2 },
  favoriteRemove: { paddingHorizontal: 5, paddingVertical: 7 },
  favoriteRemoveText: { color: colors.danger, fontSize: 10, fontWeight: '700' },
  group: { paddingVertical: 0, gap: 0 },
  pill: { minWidth: 54, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: colors.sagePale, borderRadius: 999, alignItems: 'center' },
  pillText: { color: colors.sageDark, fontWeight: '700' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  stepButton: { width: 30, height: 30, borderRadius: 15, backgroundColor: colors.sagePale, alignItems: 'center', justifyContent: 'center' },
  stepText: { color: colors.sageDark, fontSize: 16, fontWeight: '700' },
  stepValue: { minWidth: 42, color: colors.ink, fontSize: 12, fontWeight: '700', textAlign: 'center', fontVariant: ['tabular-nums'] },
  notificationTestRow: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 8, borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth },
  notificationStatus: { flex: 1, color: colors.secondary, fontSize: 9, lineHeight: 12 },
  jumuahActions: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  linkButton: { paddingVertical: 9 },
  linkButtonText: { color: colors.sageDark, fontWeight: '800', fontSize: 13 },
  removeText: { color: colors.danger, fontWeight: '700', fontSize: 12 },
  adhanSection: { paddingVertical: 9, gap: 6, borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth },
  soundTitle: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  prayerSoundRow: { gap: 5, paddingVertical: 7, borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth },
  prayerSoundHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  prayerSoundName: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  soundChoices: { flexDirection: 'row', gap: 5, paddingRight: 4 },
  soundChoice: { borderColor: colors.line, borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 6 },
  soundSelected: { backgroundColor: colors.sage, borderColor: colors.sage },
  soundChoiceText: { color: colors.secondary, fontSize: 10, fontWeight: '700' },
  soundSelectedText: { color: '#fff' },
  soundNote: { color: colors.secondary, fontSize: 10, lineHeight: 14 },
  offText: { color: colors.secondary, fontSize: 11 },
  previewButton: { alignSelf: 'flex-start', backgroundColor: colors.sagePale, borderRadius: 9, paddingHorizontal: 9, paddingVertical: 6 },
  previewText: { color: colors.sageDark, fontSize: 11, fontWeight: '800' },
  audioActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stopButton: { alignSelf: 'center', paddingHorizontal: 7, paddingVertical: 6 },
  stopText: { color: colors.danger, fontSize: 10, fontWeight: '700' },
  soundBuildNote: { color: colors.secondary, fontSize: 9, lineHeight: 13 },
  accountCard: { gap: 10 },
  accountTopRow: { flexDirection: 'row', alignItems: 'center' },
  accountCopy: { flex: 1 },
  accountTitle: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  accountEmail: { color: colors.secondary, fontSize: 12, marginTop: 3 },
  signOutButton: { backgroundColor: colors.sagePale, borderRadius: 999, paddingHorizontal: 13, paddingVertical: 9 },
  signOutText: { color: colors.sageDark, fontSize: 12, fontWeight: '800' },
  deleteAccountButton: { alignSelf: 'flex-start', paddingVertical: 5 },
  deleteAccountText: { color: colors.danger, fontSize: 11, fontWeight: '700' },
  accountLinks: { flexDirection: 'row', gap: 18, borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 },
  accountLinkText: { color: colors.sageDark, fontSize: 11, fontWeight: '800' },
  privacy: { color: colors.secondary, fontSize: 12, lineHeight: 18, textAlign: 'center', paddingHorizontal: 20 },
});
