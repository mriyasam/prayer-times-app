import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/theme';

type Props = {
  latitude: number;
  longitude: number;
  radius?: number;
  address: string;
};

export function WorkMap({ radius, address }: Props) {
  return (
    <View style={styles.frame}>
      <Text style={styles.title}>{radius ? `${radius} m work zone` : 'Location preview'}</Text>
      <Text style={styles.address}>{address}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { height: 220, borderRadius: 14, borderColor: colors.line, borderWidth: 1, backgroundColor: colors.sagePale, alignItems: 'center', justifyContent: 'center', padding: 24 },
  title: { color: colors.ink, fontSize: 17, fontWeight: '800' },
  address: { color: colors.secondary, fontSize: 13, textAlign: 'center', marginTop: 4 },
});
