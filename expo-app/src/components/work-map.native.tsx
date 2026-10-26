import { StyleSheet, View } from 'react-native';
import MapView, { Circle, Marker } from 'react-native-maps';

import { colors } from '@/theme';

type Props = {
  latitude: number;
  longitude: number;
  radius: number;
  address: string;
};

export function WorkMap({ latitude, longitude, radius, address }: Props) {
  const coordinate = { latitude, longitude };
  return (
    <View style={styles.frame}>
      <MapView
        style={StyleSheet.absoluteFill}
        region={{ ...coordinate, latitudeDelta: 0.004, longitudeDelta: 0.004 }}
        scrollEnabled={false}
        zoomEnabled={false}>
        <Marker coordinate={coordinate} title="Work" description={address} />
        <Circle center={coordinate} radius={radius} fillColor="rgba(13,156,146,0.18)" strokeColor={colors.teal} strokeWidth={2} />
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { height: 220, overflow: 'hidden', borderRadius: 14, borderColor: colors.line, borderWidth: 1 },
});
