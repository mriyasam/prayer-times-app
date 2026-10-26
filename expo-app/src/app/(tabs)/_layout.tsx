import { Tabs } from 'expo-router';
import { ColorValue, StyleSheet, Text } from 'react-native';

import { colors } from '@/theme';

function TabIcon({ value, color }: { value: string; color: ColorValue }) {
  return <Text style={[styles.icon, { color }]}>{value}</Text>;
}

export default function TabLayout() {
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
      <Tabs.Screen name="qibla" options={{ title: 'Qibla', tabBarIcon: ({ color }) => <TabIcon value="⌁" color={color} /> }} />
      <Tabs.Screen name="work" options={{ title: 'Work', tabBarIcon: ({ color }) => <TabIcon value="▣" color={color} /> }} />
      <Tabs.Screen name="purchase" options={{ title: 'Purchase', tabBarIcon: ({ color }) => <TabIcon value="＋" color={color} /> }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: ({ color }) => <TabIcon value="⚙" color={color} /> }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: { height: 86, paddingTop: 7, paddingBottom: 19, backgroundColor: '#FCFBF8', borderTopColor: colors.line },
  label: { fontSize: 10, fontWeight: '600' },
  icon: { fontSize: 21, lineHeight: 24 },
});
