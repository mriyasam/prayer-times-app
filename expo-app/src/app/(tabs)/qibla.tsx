import * as Location from 'expo-location';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { EmptyLocation, Screen } from '@/components/primitives';
import { useApp } from '@/context/app-provider';
import { calculateQibla } from '@/lib/prayer-times';
import { colors } from '@/theme';

export default function QiblaScreen() {
  const { coordinates, locationError, requestLocation } = useApp();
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
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: 'center', paddingTop: 30, gap: 12 },
  compass: { width: 290, height: 290, borderRadius: 145, borderWidth: 22, borderColor: colors.sagePale, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  north: { position: 'absolute', top: 16, color: colors.secondary, fontWeight: '800' },
  needle: { height: 220, alignItems: 'center', justifyContent: 'space-between' },
  arrow: { color: colors.teal, fontSize: 52, lineHeight: 55 },
  kaaba: { color: colors.ink, fontSize: 32 },
  bearing: { color: colors.ink, fontSize: 26, fontWeight: '700', marginTop: 12 },
  detail: { color: colors.secondary, fontSize: 15, textAlign: 'center' },
  accuracy: { color: colors.secondary, fontSize: 12, textAlign: 'center', marginTop: 6 },
});
