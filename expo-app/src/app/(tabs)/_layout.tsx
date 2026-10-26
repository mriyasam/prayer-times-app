import { Redirect, Tabs } from 'expo-router';
import { ActivityIndicator, ColorValue, StyleSheet, Text, View } from 'react-native';

import { useApp } from '@/context/app-provider';
import { colors } from '@/theme';

function TabIcon({ value, color, focused }: { value: string; color: ColorValue; focused: boolean }) {
  return <View style={[styles.iconWrap, focused && styles.iconWrapActive]}><Text style={[styles.icon, { color }]}>{value}</Text></View>;
}

export default function TabLayout() {
  const { authStatus } = useApp();
  if (authStatus === 'checking') {
    return <View style={styles.loading}><ActivityIndicator color={colors.sageDark} /></View>;
  }
  if (authStatus !== 'signed-in') return <Redirect href="/" />;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.sageDark,
        tabBarInactiveTintColor: '#7C837D',
        tabBarStyle: styles.tabBar,
        tabBarLabelStyle: styles.label,
      }}>
      <Tabs.Screen name="index" options={{ title: 'Prayer', tabBarIcon: ({ color, focused }) => <TabIcon value="☀" color={color} focused={focused} /> }} />
      <Tabs.Screen name="tracking" options={{ href: null }} />
      <Tabs.Screen name="qibla" options={{ title: 'Qibla', tabBarIcon: ({ color, focused }) => <TabIcon value="🧭" color={color} focused={focused} /> }} />
      <Tabs.Screen name="work" options={{ title: 'Work', tabBarIcon: ({ color, focused }) => <TabIcon value="⏱" color={color} focused={focused} /> }} />
      <Tabs.Screen name="purchase" options={{ title: 'Shopping', tabBarIcon: ({ color, focused }) => <TabIcon value="🛒" color={color} focused={focused} /> }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: ({ color, focused }) => <TabIcon value="⚙" color={color} focused={focused} /> }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.canvas },
  tabBar: { height: 86, paddingTop: 7, paddingBottom: 19, backgroundColor: '#FCFBF8', borderTopColor: colors.line },
  label: { fontSize: 10, fontWeight: '600' },
  iconWrap: { width: 38, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  iconWrapActive: { backgroundColor: colors.sagePale },
  icon: { fontSize: 21, lineHeight: 24 },
});
