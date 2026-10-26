import * as Location from 'expo-location';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Linking, Modal, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { Card, PrimaryButton, Screen, SectionLabel } from '@/components/primitives';
import { WorkMap } from '../../components/work-map';
import { useApp } from '@/context/app-provider';
import { assignedWorkPlaceForEmail, knownPlaces } from '@/lib/known-places';
import { colors } from '@/theme';
import { WorkLocation, WorkSession } from '@/types';

function clockText(minutes: number) {
  const hour = Math.floor(minutes / 60);
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`;
}

function sessionMinutes(start: string, end?: string) {
  return Math.max(0, Math.floor(((end ? new Date(end) : new Date()).getTime() - new Date(start).getTime()) / 60000));
}

function durationText(minutes: number) {
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

function startOfWeek(date: Date) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  start.setDate(start.getDate() - start.getDay());
  return start;
}

function endOfWeek(start: Date) {
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  end.setHours(23, 59, 59, 999);
  return end;
}

function weekLabel(start: Date) {
  const end = endOfWeek(start);
  const month = start.toLocaleDateString([], { month: 'long' });
  const startText = start.toLocaleDateString([], { month: 'short', day: 'numeric' });
  const endText = end.toLocaleDateString([], { month: 'short', day: 'numeric' });
  return `${month} • ${startText}–${endText}`;
}

function verifiedAddress(place: Location.LocationGeocodedAddress, fallback: string) {
  return [place.name, place.street, place.city, place.region, place.postalCode, place.country]
    .filter((part, index, parts) => Boolean(part) && parts.indexOf(part) === index)
    .join(', ') || fallback;
}

function editableTime(value: string) {
  return new Date(value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });
}

function dateWithEditedTime(original: string, input: string) {
  const match = input.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 1 || hour > 12 || minute < 0 || minute > 59) return null;
  const date = new Date(original);
  const normalizedHour = (hour % 12) + (match[3].toUpperCase() === 'PM' ? 12 : 0);
  date.setHours(normalizedHour, minute, 0, 0);
  return date;
}

export default function WorkScreen() {
  const { activeSession, authEmail, coordinates, deleteWorkSession, insideWorkRadius, locationAddress, locationLabel, locationRefreshing, requestLocation, settings, toggleWorkSession, updateSettings, updateWorkSession, workSessions } = useApp();
  const assignedWorkPlace = assignedWorkPlaceForEmail(authEmail);
  const [searching, setSearching] = useState(false);
  const [addressMessage, setAddressMessage] = useState<string | null>(null);
  const [mapAddress, setMapAddress] = useState(locationAddress || locationLabel);
  const [mapLocation, setMapLocation] = useState<WorkLocation | null>(null);
  const [followCurrentLocation, setFollowCurrentLocation] = useState(true);
  const [weekOpen, setWeekOpen] = useState(false);
  const [selectedWeek, setSelectedWeek] = useState(startOfWeek(new Date()));
  const [editingSession, setEditingSession] = useState<WorkSession | null>(null);
  const [editStart, setEditStart] = useState('');
  const [editEnd, setEditEnd] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const toggleColor = { false: '#CDD1CC', true: colors.teal };

  const weeks = useMemo(() => Array.from({ length: 12 }, (_, index) => {
    const date = startOfWeek(new Date());
    date.setDate(date.getDate() - index * 7);
    return date;
  }), []);

  const weekSessions = useMemo(() => {
    const end = endOfWeek(selectedWeek);
    return workSessions.filter((session) => {
      const start = new Date(session.clockIn);
      return start >= selectedWeek && start <= end;
    }).sort((a, b) => new Date(a.clockIn).getTime() - new Date(b.clockIn).getTime());
  }, [selectedWeek, workSessions]);
  const totalMinutes = weekSessions.reduce((total, session) => total + sessionMinutes(session.clockIn, session.clockOut), 0);

  const openSessionEditor = (session: WorkSession) => {
    if (!session.clockOut) return;
    setEditingSession(session);
    setEditStart(editableTime(session.clockIn));
    setEditEnd(editableTime(session.clockOut));
    setEditError(null);
  };

  const reviewSessionEdit = () => {
    if (!editingSession?.clockOut) return;
    const nextStart = dateWithEditedTime(editingSession.clockIn, editStart);
    const nextEnd = dateWithEditedTime(editingSession.clockOut, editEnd);
    if (!nextStart || !nextEnd) {
      setEditError('Enter both times like 9:00 AM or 5:30 PM.');
      return;
    }
    if (nextEnd <= nextStart) {
      setEditError('End time must be later than start time.');
      return;
    }
    Alert.alert(
      'Confirm work history change',
      `${editableTime(editingSession.clockIn)} – ${editableTime(editingSession.clockOut)}\nwill change to\n${editableTime(nextStart.toISOString())} – ${editableTime(nextEnd.toISOString())}`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Save changes', onPress: () => { updateWorkSession(editingSession.id, nextStart.toISOString(), nextEnd.toISOString()); setEditingSession(null); } },
      ],
    );
  };

  const confirmDeleteSession = (session: WorkSession) => {
    Alert.alert(
      'Delete work entry?',
      `${new Date(session.clockIn).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}\n${editableTime(session.clockIn)} – ${session.clockOut ? editableTime(session.clockOut) : 'Now'}\n\nThis cannot be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteWorkSession(session.id) },
      ],
    );
  };

  const findAddress = useCallback(async (requestedAddress = mapAddress) => {
    const searchAddress = requestedAddress.trim();
    if (!searchAddress) return;
    setFollowCurrentLocation(false);
    setSearching(true);
    setAddressMessage(null);
    try {
      const matches = await Location.geocodeAsync(searchAddress);
      const match = matches[0];
      if (!match) {
        setAddressMessage('No reliable map match was found. Add the city, province, and postal code.');
        return;
      }
      const places = await Location.reverseGeocodeAsync({ latitude: match.latitude, longitude: match.longitude });
      const known = knownPlaces.find((place) => place.address.toLowerCase() === searchAddress.toLowerCase());
      const mapAddress = places[0] ? verifiedAddress(places[0], searchAddress) : searchAddress;
      const label = known ? `${known.name} • ${known.address}` : mapAddress;
      setMapAddress(searchAddress);
      setMapLocation({
        address: searchAddress,
        verifiedAddress: label,
        latitude: match.latitude,
        longitude: match.longitude,
      });
      setAddressMessage('Map location found. Automatic work tracking remains tied to your assigned office.');
    } catch {
      setAddressMessage('Address search is unavailable. Check your connection and Location permission.');
    } finally {
      setSearching(false);
    }
  }, [mapAddress]);

  useEffect(() => {
    if (!followCurrentLocation || !coordinates) return;
    const address = locationAddress || locationLabel || 'Current location';
    void Promise.resolve().then(() => {
      setMapAddress(address);
      setMapLocation({ address, verifiedAddress: locationLabel && locationAddress ? `${locationLabel} • ${locationAddress}` : address, latitude: coordinates.latitude, longitude: coordinates.longitude });
    });
  }, [coordinates, followCurrentLocation, locationAddress, locationLabel]);

  const refreshMapLocation = async () => {
    setFollowCurrentLocation(true);
    setAddressMessage(null);
    await requestLocation();
  };

  const workLocation = settings.workLocation;
  return (
    <Screen title="Work Tracking">
      <Card style={styles.hero}>
        <View style={styles.shiftHeader}>
          <View style={[styles.shiftDot, activeSession && styles.shiftDotActive]} />
          <View style={styles.shiftCopy}>
            <Text style={styles.eyebrow}>{activeSession ? 'ON SHIFT' : 'OFF SHIFT'}</Text>
            <Text style={styles.schedule}>{clockText(settings.workStartMinutes)} – {clockText(settings.workEndMinutes)}</Text>
          </View>
          <View style={[styles.zoneBadge, insideWorkRadius && styles.zoneBadgeInside]}>
            <Text style={[styles.zoneBadgeText, insideWorkRadius && styles.zoneBadgeTextInside]}>{insideWorkRadius ? 'IN OFFICE' : 'AWAY'}</Text>
          </View>
        </View>
        <View style={styles.shiftFooter}>
          <Text style={styles.started}>{activeSession
            ? `Started ${new Date(activeSession.clockIn).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true })}`
            : settings.autoWorkTracking ? 'Starts automatically inside the work zone' : 'Automatic tracking is off'}</Text>
          <Pressable disabled={!activeSession && !insideWorkRadius} onPress={toggleWorkSession} style={({ pressed }) => [styles.clockButton, !activeSession && !insideWorkRadius && styles.clockButtonDisabled, pressed && styles.pressed]}>
            <Text style={styles.clockButtonText}>{activeSession ? 'Clock out' : insideWorkRadius ? 'Clock in' : 'At office only'}</Text>
          </Pressable>
        </View>
      </Card>

      <SectionLabel>WORK LOCATION</SectionLabel>
      <Card>
        <View style={styles.addressRow}>
          <TextInput value={mapAddress} onChangeText={(value) => { setMapAddress(value); setFollowCurrentLocation(false); }} placeholder="Enter an address to check" autoCapitalize="words" returnKeyType="search" onSubmitEditing={() => findAddress()} style={[styles.input, styles.addressInput]} />
          <Pressable disabled={locationRefreshing} onPress={() => { void refreshMapLocation(); }} style={({ pressed }) => [styles.mapRefreshButton, pressed && styles.pressed]}><Text style={styles.mapRefreshText}>{locationRefreshing ? '…' : '↻'}</Text></Pressable>
        </View>
        <PrimaryButton label={searching ? 'Checking address…' : 'Show location on map'} onPress={() => findAddress()} />
        <View style={styles.placeChips}>{knownPlaces.map((place) => <Pressable key={place.name} onPress={() => { setMapAddress(place.address); void findAddress(place.address); }} style={styles.placeChip}><Text style={styles.placeChipText}>{place.name}</Text></Pressable>)}</View>
        {addressMessage ? <Text style={styles.message}>{addressMessage}</Text> : null}
        {mapLocation ? (
          <>
            <Text style={styles.verified}>{followCurrentLocation ? '⌖ Current location' : '✓ Map preview'} • {mapLocation.verifiedAddress}</Text>
            <WorkMap latitude={mapLocation.latitude} longitude={mapLocation.longitude} address={mapLocation.verifiedAddress} />
            <View style={styles.zoneRow}>
              <Text style={styles.zone}>{followCurrentLocation ? 'Your refreshed phone location' : 'Viewing searched location'}</Text>
              <Pressable onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${mapLocation.latitude},${mapLocation.longitude}`)}><Text style={styles.mapLink}>Open Google Maps</Text></Pressable>
            </View>
          </>
        ) : null}
        {workLocation ? <View style={styles.assignedZone}><Text style={styles.assignedZoneLabel}>AUTOMATIC WORK ZONE</Text><Text style={styles.assignedZoneName}>{assignedWorkPlace.name} • {assignedWorkPlace.address}</Text><Text style={styles.assignedZoneStatus}>{insideWorkRadius ? `Inside ${settings.workRadiusMeters} m zone` : `${settings.workRadiusMeters} m arrival zone active`}</Text></View> : null}
        <View style={styles.switchRow}><Text style={styles.switchLabel}>Sound</Text><Switch value={settings.sound} onValueChange={(sound) => updateSettings({ sound })} trackColor={toggleColor} /></View>
        <View style={styles.switchRow}><Text style={styles.switchLabel}>Vibrate</Text><Switch value={settings.vibrate} onValueChange={(vibrate) => updateSettings({ vibrate })} trackColor={toggleColor} /></View>
        <View style={styles.switchRow}><View style={styles.switchCopy}><Text style={styles.switchLabel}>Automatic clock in/out</Text><Text style={styles.switchNote}>Uses the {settings.workRadiusMeters} m office zone</Text></View><Switch value={settings.autoWorkTracking} onValueChange={(autoWorkTracking) => updateSettings({ autoWorkTracking })} trackColor={toggleColor} /></View>
        <Text style={styles.limit}>Expo Go can automate shifts while the app is open. Closed-app tracking requires an installed iOS build.</Text>
      </Card>

      <SectionLabel>WORK HISTORY</SectionLabel>
      <Pressable onPress={() => setWeekOpen((open) => !open)} style={styles.weekSelector}>
        <Text style={styles.weekSelectorText}>{weekLabel(selectedWeek)}</Text><Text style={styles.chevron}>{weekOpen ? '⌃' : '⌄'}</Text>
      </Pressable>
      {weekOpen ? (
        <Card style={styles.weekMenu}>
          {weeks.map((week) => (
            <Pressable key={week.toISOString()} onPress={() => { setSelectedWeek(week); setWeekOpen(false); }} style={styles.weekOption}>
              <Text style={[styles.weekOptionText, week.getTime() === selectedWeek.getTime() && styles.weekOptionSelected]}>{weekLabel(week)}</Text>
            </Pressable>
          ))}
        </Card>
      ) : null}
      <Card style={styles.totalCard}><Text style={styles.totalLabel}>WEEKLY TOTAL</Text><Text style={styles.total}>{durationText(totalMinutes)}</Text><Text style={styles.sunSat}>Sunday to Saturday</Text></Card>
      {weekSessions.length === 0 ? (
        <Card><Text style={styles.empty}>No work hours saved for this week.</Text></Card>
      ) : weekSessions.map((session) => (
        <Card key={session.id} style={styles.session}>
          <View style={styles.sessionCopy}>
            <Text style={styles.day}>{new Date(session.clockIn).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}</Text>
            <Text style={styles.range}>{new Date(session.clockIn).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true })} – {session.clockOut ? new Date(session.clockOut).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true }) : 'Now'}</Text>
          </View>
          <View style={styles.sessionRight}>
            <Text style={styles.duration}>{durationText(sessionMinutes(session.clockIn, session.clockOut))}</Text>
            {session.clockOut ? <View style={styles.historyActions}><Pressable onPress={() => openSessionEditor(session)} style={styles.historyButton}><Text style={styles.historyButtonText}>Edit</Text></Pressable><Pressable onPress={() => confirmDeleteSession(session)} style={styles.historyButton}><Text style={styles.deleteText}>Delete</Text></Pressable></View> : null}
          </View>
        </Card>
      ))}
      <Modal transparent visible={Boolean(editingSession)} animationType="fade" onRequestClose={() => setEditingSession(null)}>
        <Pressable style={styles.backdrop} onPress={() => setEditingSession(null)}><Pressable style={styles.editor} onPress={() => undefined}>
          <Text style={styles.editorTitle}>Edit work entry</Text>
          <Text style={styles.editorDate}>{editingSession ? new Date(editingSession.clockIn).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' }) : ''}</Text>
          <Text style={styles.fieldLabel}>START TIME</Text>
          <TextInput value={editStart} onChangeText={setEditStart} placeholder="9:00 AM" autoCapitalize="characters" style={styles.input} />
          <Text style={styles.fieldLabel}>END TIME</Text>
          <TextInput value={editEnd} onChangeText={setEditEnd} placeholder="5:00 PM" autoCapitalize="characters" style={styles.input} />
          {editError ? <Text style={styles.editError}>{editError}</Text> : null}
          <PrimaryButton label="Review changes" onPress={reviewSessionEdit} />
          <Pressable onPress={() => setEditingSession(null)} style={styles.cancelEdit}><Text style={styles.cancelEditText}>Cancel</Text></Pressable>
        </Pressable></Pressable>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { minHeight: 112, justifyContent: 'center', padding: 15, gap: 11 },
  shiftHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  shiftDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.secondary },
  shiftDotActive: { backgroundColor: colors.teal },
  shiftCopy: { flex: 1 },
  eyebrow: { color: colors.secondary, fontSize: 12, fontWeight: '800', letterSpacing: 1.2 },
  schedule: { color: colors.ink, fontSize: 18, fontWeight: '800', marginTop: 2, fontVariant: ['tabular-nums'] },
  zoneBadge: { borderRadius: 999, backgroundColor: colors.sagePale, paddingHorizontal: 9, paddingVertical: 6 },
  zoneBadgeInside: { backgroundColor: colors.teal },
  zoneBadgeText: { color: colors.sageDark, fontSize: 9, fontWeight: '900', letterSpacing: 0.5 },
  zoneBadgeTextInside: { color: '#fff' },
  shiftFooter: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 },
  started: { flex: 1, color: colors.secondary, fontSize: 11, lineHeight: 15 },
  clockButton: { borderRadius: 999, backgroundColor: colors.sage, paddingHorizontal: 13, paddingVertical: 8 },
  clockButtonDisabled: { backgroundColor: colors.secondary, opacity: 0.62 },
  clockButtonText: { color: '#fff', fontSize: 11, fontWeight: '800' },
  pressed: { opacity: 0.7 },
  input: { minHeight: 48, borderColor: colors.line, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, color: colors.ink, backgroundColor: '#FBFBF8', fontSize: 15 },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  addressInput: { flex: 1 },
  mapRefreshButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.sagePale, alignItems: 'center', justifyContent: 'center' },
  mapRefreshText: { color: colors.sageDark, fontSize: 22, fontWeight: '900' },
  message: { color: colors.secondary, fontSize: 12, lineHeight: 18 },
  placeChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  placeChip: { backgroundColor: colors.sagePale, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 7 },
  placeChipText: { color: colors.sageDark, fontSize: 11, fontWeight: '800' },
  verified: { color: colors.sageDark, fontSize: 13, fontWeight: '700', lineHeight: 18 },
  zoneRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  zone: { color: colors.teal, fontWeight: '700', fontSize: 12 },
  mapLink: { color: colors.sageDark, fontWeight: '800', fontSize: 12 },
  assignedZone: { borderRadius: 12, backgroundColor: '#F3F6F2', borderColor: colors.line, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10 },
  assignedZoneLabel: { color: colors.secondary, fontSize: 9, fontWeight: '900', letterSpacing: 0.8 },
  assignedZoneName: { color: colors.ink, fontSize: 12, fontWeight: '800', marginTop: 3 },
  assignedZoneStatus: { color: colors.teal, fontSize: 11, fontWeight: '700', marginTop: 3 },
  switchRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth },
  switchCopy: { flex: 1, paddingRight: 12 },
  switchLabel: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  switchNote: { color: colors.secondary, fontSize: 10, marginTop: 2 },
  limit: { color: colors.secondary, fontSize: 11, lineHeight: 16 },
  weekSelector: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.line, borderRadius: 14, minHeight: 50, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  weekSelectorText: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  chevron: { color: colors.sageDark, fontSize: 18 },
  weekMenu: { paddingVertical: 4, gap: 0 },
  weekOption: { paddingVertical: 12, borderBottomColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth },
  weekOptionText: { color: colors.secondary, fontSize: 14 },
  weekOptionSelected: { color: colors.sageDark, fontWeight: '800' },
  totalCard: { backgroundColor: colors.sageDark },
  totalLabel: { color: '#D8E5D8', fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  total: { color: '#fff', fontSize: 30, fontWeight: '800' },
  sunSat: { color: '#D8E5D8', fontSize: 12 },
  empty: { color: colors.secondary, textAlign: 'center' },
  session: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sessionCopy: { flex: 1, paddingRight: 10 },
  sessionRight: { alignItems: 'flex-end', gap: 7 },
  day: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  range: { color: colors.secondary, fontSize: 13, marginTop: 4 },
  duration: { color: colors.sageDark, fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  historyActions: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  historyButton: { borderRadius: 999, backgroundColor: colors.sagePale, paddingHorizontal: 9, paddingVertical: 6 },
  historyButtonText: { color: colors.sageDark, fontSize: 10, fontWeight: '800' },
  deleteText: { color: colors.danger, fontSize: 10, fontWeight: '800' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.36)', justifyContent: 'center', padding: 24 },
  editor: { backgroundColor: colors.card, borderRadius: 22, padding: 20, gap: 10 },
  editorTitle: { color: colors.ink, fontFamily: 'Georgia', fontSize: 24 },
  editorDate: { color: colors.secondary, fontSize: 13, marginBottom: 2 },
  fieldLabel: { color: colors.secondary, fontSize: 10, fontWeight: '900', letterSpacing: 0.8, marginTop: 3 },
  editError: { color: colors.danger, fontSize: 12, lineHeight: 17 },
  cancelEdit: { alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 6 },
  cancelEditText: { color: colors.secondary, fontSize: 12, fontWeight: '800' },
});
