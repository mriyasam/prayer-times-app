import * as Location from 'expo-location';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, EmptyLocation, Screen } from '@/components/primitives';
import { useApp } from '@/context/app-provider';
import { calculateQibla } from '@/lib/prayer-times';
import { colors } from '@/theme';

const KAABA = { latitude: 21.4225, longitude: 39.8262 };

function distanceToKaaba(latitude: number, longitude: number) {
  const toRadians = (value: number) => value * Math.PI / 180;
  const latitudeDelta = toRadians(KAABA.latitude - latitude);
  const longitudeDelta = toRadians(KAABA.longitude - longitude);
  const a = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(toRadians(latitude)) * Math.cos(toRadians(KAABA.latitude)) * Math.sin(longitudeDelta / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function coordinateText(latitude: number, longitude: number) {
  return `${Math.abs(latitude).toFixed(3)}°${latitude >= 0 ? 'N' : 'S'}, ${Math.abs(longitude).toFixed(3)}°${longitude >= 0 ? 'E' : 'W'}`;
}

export default function QiblaScreen() {
  const {
    altitudeAccuracyMeters,
    altitudeMeters,
    cityName,
    coordinates,
    locationAddress,
    locationError,
    locationLabel,
    locationRefreshing,
    requestLocation,
  } = useApp();
  const [heading, setHeading] = useState(0);
  const [accuracy, setAccuracy] = useState(0);

  useEffect(() => {
    if (!coordinates) return;
    let subscription: Location.LocationSubscription | undefined;
    Location.watchHeadingAsync((value) => {
      setHeading(value.trueHeading >= 0 ? value.trueHeading : value.magHeading);
      setAccuracy(value.accuracy);
    }).then((value) => { subscription = value; });
    return () => subscription?.remove();
  }, [coordinates]);

  const bearing = useMemo(
    () => coordinates ? calculateQibla(coordinates.latitude, coordinates.longitude) : 0,
    [coordinates],
  );
  const rotation = bearing - heading;
  const kaabaDistance = coordinates ? distanceToKaaba(coordinates.latitude, coordinates.longitude) : 0;
  const altitudeFeet = altitudeMeters === null ? null : altitudeMeters * 3.28084;

  return (
    <Screen title="Qibla">
      {!coordinates ? (
        <EmptyLocation purpose="To calculate the direction of the Kaaba." error={locationError} onPress={requestLocation} />
      ) : (
        <View style={styles.content}>
          <View style={styles.compass}>
            <Text style={styles.north}>N</Text>
            <View style={[styles.needle, { transform: [{ rotate: `${rotation}deg` }] }]}>
              <Text style={styles.arrow}>▲</Text>
              <Text style={styles.kaaba}>▣</Text>
            </View>
          </View>
          <Text style={styles.bearing}>Qibla {Math.round(bearing)}°</Text>
          <Text style={styles.detail}>Turn until the green arrow points straight up.</Text>
          <Text style={styles.accuracy}>{accuracy >= 2 ? 'Compass calibrated' : 'Move the phone in a figure-eight to improve accuracy'}</Text>
          <View style={styles.statsGrid}>
            <Card style={styles.statCard}>
              <Text style={styles.statLabel}>ALTITUDE</Text>
              <Text style={styles.statValue}>{altitudeMeters === null ? 'Unavailable' : `${Math.round(altitudeMeters)} m`}</Text>
              <Text style={styles.statNote}>{altitudeFeet === null ? 'Refresh outdoors for GPS altitude' : `${Math.round(altitudeFeet)} ft${altitudeAccuracyMeters ? ` • ±${Math.round(altitudeAccuracyMeters)} m` : ''}`}</Text>
            </Card>
            <Card style={styles.statCard}>
              <Text style={styles.statLabel}>DISTANCE TO KAABA</Text>
              <Text style={styles.statValue}>{Math.round(kaabaDistance).toLocaleString()} km</Text>
              <Text style={styles.statNote}>Great-circle distance</Text>
            </Card>
          </View>
          <Card style={styles.locationCard}>
            <View style={styles.locationHeader}>
              <View style={styles.locationCopy}>
                <Text style={styles.statLabel}>CURRENT LOCATION</Text>
                <Text style={styles.locationName}>{locationLabel}</Text>
                {locationAddress ? <Text style={styles.locationAddress}>{locationAddress}</Text> : null}
                {cityName && cityName !== locationLabel ? <Text style={styles.locationCity}>{cityName}</Text> : null}
              </View>
              <Pressable disabled={locationRefreshing} onPress={() => { void requestLocation(); }} style={({ pressed }) => [styles.refreshButton, pressed && styles.pressed, locationRefreshing && styles.refreshDisabled]}>
                <Text style={styles.refreshText}>{locationRefreshing ? '…' : '↻'}</Text>
              </Pressable>
            </View>
            <View style={styles.coordinateRow}>
              <Text style={styles.coordinate}>{coordinateText(coordinates.latitude, coordinates.longitude)}</Text>
              <Text style={styles.coordinate}>Bearing {Math.round(bearing)}°</Text>
            </View>
          </Card>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: 'center', paddingTop: 14, gap: 12 },
  compass: { width: 290, height: 290, borderRadius: 145, borderWidth: 22, borderColor: colors.sagePale, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  north: { position: 'absolute', top: 16, color: colors.secondary, fontWeight: '800' },
  needle: { height: 220, alignItems: 'center', justifyContent: 'space-between' },
  arrow: { color: colors.teal, fontSize: 52, lineHeight: 55 },
  kaaba: { color: colors.ink, fontSize: 32 },
  bearing: { color: colors.ink, fontSize: 26, fontWeight: '700', marginTop: 12 },
  detail: { color: colors.secondary, fontSize: 15, textAlign: 'center' },
  accuracy: { color: colors.secondary, fontSize: 12, textAlign: 'center', marginTop: 6 },
  statsGrid: { width: '100%', flexDirection: 'row', gap: 10, marginTop: 10 },
  statCard: { flex: 1, minHeight: 112, padding: 14, justifyContent: 'center' },
  statLabel: { color: colors.secondary, fontSize: 9, fontWeight: '900', letterSpacing: 1 },
  statValue: { color: colors.ink, fontSize: 18, fontWeight: '800', marginTop: 7 },
  statNote: { color: colors.secondary, fontSize: 10, lineHeight: 14, marginTop: 4 },
  locationCard: { width: '100%', padding: 15 },
  locationHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  locationCopy: { flex: 1 },
  locationName: { color: colors.ink, fontSize: 17, fontWeight: '800', marginTop: 5 },
  locationAddress: { color: colors.secondary, fontSize: 11, lineHeight: 16, marginTop: 3 },
  locationCity: { color: colors.secondary, fontSize: 11, marginTop: 3 },
  refreshButton: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.sagePale },
  refreshDisabled: { opacity: 0.5 },
  refreshText: { color: colors.sageDark, fontSize: 20, fontWeight: '800' },
  coordinateRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10, borderTopColor: colors.line, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, marginTop: 10 },
  coordinate: { color: colors.sageDark, fontSize: 10, fontWeight: '700' },
  pressed: { opacity: 0.7 },
});
