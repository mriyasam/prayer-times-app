import { Redirect, Tabs } from 'expo-router';
import { ActivityIndicator, ColorValue, StyleSheet, Text, View } from 'react-native';

import { useApp } from '@/context/app-provider';
import { colors } from '@/theme';

function TabIcon({ value, color }: { value: string; color: ColorValue }) {
  return <Text style={[styles.icon, { color }]}>{value}</Text>;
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
      <Tabs.Screen name="index" options={{ title: 'Prayer', tabBarIcon: ({ color }) => <TabIcon value="☀" color={color} /> }} />
      <Tabs.Screen name="tracking" options={{ href: null }} />
      <Tabs.Screen name="qibla" options={{ title: 'Qibla', tabBarIcon: ({ color }) => <TabIcon value="🧭" color={color} /> }} />
      <Tabs.Screen name="work" options={{ title: 'Work', tabBarIcon: ({ color }) => <TabIcon value="⏱" color={color} /> }} />
      <Tabs.Screen name="purchase" options={{ title: 'Purchase', tabBarIcon: ({ color }) => <TabIcon value="🛒" color={color} /> }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: ({ color }) => <TabIcon value="⚙" color={color} /> }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.canvas },
  tabBar: { height: 86, paddingTop: 7, paddingBottom: 19, backgroundColor: '#FCFBF8', borderTopColor: colors.line },
  label: { fontSize: 10, fontWeight: '600' },
  icon: { fontSize: 21, lineHeight: 24 },
});
