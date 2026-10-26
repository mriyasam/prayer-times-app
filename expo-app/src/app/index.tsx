import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '@/theme';

export default function Index() {
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.imageFrame}>
        <Image source={require('../../assets/images/haramain-landing.png')} contentFit="cover" contentPosition="center" style={styles.image} />
        <View style={styles.scrim} />
        <View style={styles.imageCopy}>
          <Text style={styles.kicker}>MAKKAH • MADINAH • AL-QUDS</Text>
          <Text style={styles.title}>Darul Ilm</Text>
          <Text style={styles.subtitle}>Prayer Times & Timesheet App</Text>
        </View>
      </View>
      <View style={styles.bottom}>
        <Text style={styles.message}>Prayer, direction, daily reflection, and work hours—together in one private app.</Text>
        <Pressable onPress={() => router.replace('/(tabs)')} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
          <Text style={styles.buttonText}>Open app</Text>
        </Pressable>
        <Text style={styles.private}>Your entries stay on this iPhone.</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas, padding: 14, gap: 18 },
  imageFrame: { flex: 1, minHeight: 420, borderRadius: 30, overflow: 'hidden', backgroundColor: colors.sageDark },
  image: { position: 'absolute', inset: 0 },
  scrim: { position: 'absolute', inset: 0, backgroundColor: 'rgba(16, 31, 23, 0.26)' },
  imageCopy: { position: 'absolute', left: 24, right: 24, bottom: 26 },
  kicker: { color: '#F6D88A', fontSize: 11, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: '#fff', fontFamily: 'Georgia', fontSize: 48, lineHeight: 53, marginTop: 5 },
  subtitle: { color: '#F4F2EC', fontSize: 17, lineHeight: 23, fontWeight: '600' },
  bottom: { gap: 12, paddingHorizontal: 8, paddingBottom: 4 },
  message: { color: colors.secondary, fontSize: 15, lineHeight: 21, textAlign: 'center' },
  button: { backgroundColor: colors.sage, borderRadius: 999, paddingVertical: 15, alignItems: 'center' },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  private: { color: colors.secondary, fontSize: 11, textAlign: 'center' },
  pressed: { opacity: 0.78 },
});
